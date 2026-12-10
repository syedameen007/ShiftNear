import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Business, BusinessVerification } from "@/types/database";

const reviewVerificationSchema = z.object({
  verificationId: z.string().uuid(),
  decision: z.enum(["VERIFIED", "REJECTED", "SUSPENDED"]),
  adminNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const { data: subRows, error } = await context.db
      .from("business_verifications")
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(100);
    if (error) throw error;

    const submissions = (subRows ?? []) as BusinessVerification[];
    const businessIds = [...new Set(submissions.map((s) => s.business_id))];
    const { data: bizRows } = businessIds.length
      ? await context.db.from("businesses").select("*").in("id", businessIds)
      : { data: [] };

    const bizMap = new Map(((bizRows ?? []) as Business[]).map((b) => [b.id, b]));
    return context.client.finish(
      NextResponse.json({
        verifications: submissions.map((s) => ({ ...s, business: bizMap.get(s.business_id) ?? null })),
      }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load verifications." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = reviewVerificationSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Provide a valid verification decision." }, { status: 400 }));
  }

  try {
    const nowIso = new Date().toISOString();
    const { data: subRow, error } = await context.db
      .from("business_verifications")
      .update({
        status: parsed.data.decision,
        admin_notes: parsed.data.adminNotes ?? null,
        reviewed_by: context.user.id,
        reviewed_at: nowIso,
      })
      .eq("id", parsed.data.verificationId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    const submission = subRow as BusinessVerification | null;
    if (!submission) {
      return context.client.finish(NextResponse.json({ error: "Verification submission not found." }, { status: 404 }));
    }

    const isVerified = parsed.data.decision === "VERIFIED";
    await Promise.all([
      context.db
        .from("businesses")
        .update({
          verification_status: parsed.data.decision,
          verification_notes: parsed.data.adminNotes ?? null,
          verified_at: isVerified ? nowIso : null,
        })
        .eq("id", submission.business_id),
      context.db
        .from("jobs")
        .update({ employer_verified_snapshot: isVerified })
        .eq("business_id", submission.business_id),
      context.db.from("admin_actions").insert({
        admin_id: context.user.id,
        action_type: `VERIFICATION_${parsed.data.decision}`,
        target_type: "business",
        target_id: submission.business_id,
        notes: parsed.data.adminNotes ?? null,
      }),
    ]);

    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: `BUSINESS_VERIFICATION_${parsed.data.decision}`,
      resourceType: "business",
      resourceId: submission.business_id,
      details: { verificationId: submission.id },
    });

    await createNotification(context.db, {
      userId: submission.owner_id,
      type: "VERIFICATION_UPDATED",
      title: `Business verification: ${parsed.data.decision.toLowerCase()}`,
      body: parsed.data.adminNotes || `Your business verification status is now ${parsed.data.decision.toLowerCase()}.`,
      actionUrl: "/employer/verification",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ verification: submission }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update verification." }, { status: 503 }));
  }
}
