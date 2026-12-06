import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAdminAction, MongoBusiness, MongoBusinessVerification, MongoJob } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

const reviewVerificationSchema = z.object({
  verificationId: z.string().uuid(),
  decision: z.enum(["VERIFIED", "REJECTED", "SUSPENDED"]),
  adminNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const submissions = await context.db
      .collection<MongoBusinessVerification>("business_verifications")
      .find({})
      .sort({ submitted_at: -1 })
      .limit(100)
      .toArray();
    const businessIds = [...new Set(submissions.map((s) => s.business_id))];
    const businesses = businessIds.length
      ? await context.db.collection<MongoBusiness>("businesses").find({ _id: { $in: businessIds } }).toArray()
      : [];
    const bizMap = new Map(businesses.map((b) => [b.id, b]));
    return context.client.finish(
      NextResponse.json({
        verifications: submissions.map((s) => serializeMongo({ ...s, business: bizMap.get(s.business_id) ?? null })),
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
    const now = new Date();
    const submission = await context.db.collection<MongoBusinessVerification>("business_verifications").findOneAndUpdate(
      { _id: parsed.data.verificationId },
      {
        $set: {
          status: parsed.data.decision,
          admin_notes: parsed.data.adminNotes ?? null,
          reviewed_by: context.user.id,
          reviewed_at: now,
          updated_at: now,
        },
      },
      { returnDocument: "after" },
    );
    if (!submission) return context.client.finish(NextResponse.json({ error: "Verification submission not found." }, { status: 404 }));

    const isVerified = parsed.data.decision === "VERIFIED";
    await Promise.all([
      context.db.collection<MongoBusiness>("businesses").updateOne(
        { _id: submission.business_id },
        {
          $set: {
            verification_status: parsed.data.decision,
            verification_notes: parsed.data.adminNotes ?? null,
            verified_at: isVerified ? now.toISOString() : null,
            updated_at: now.toISOString(),
          },
        },
      ),
      context.db.collection<MongoJob>("jobs").updateMany(
        { business_id: submission.business_id },
        { $set: { employer_verified_snapshot: isVerified, updated_at: now } },
      ),
      context.db.collection<MongoAdminAction>("admin_actions").insertOne({
        _id: randomUUID(),
        id: randomUUID(),
        admin_id: context.user.id,
        action_type: `VERIFICATION_${parsed.data.decision}`,
        target_type: "business",
        target_id: submission.business_id,
        notes: parsed.data.adminNotes ?? null,
        created_at: now,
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

    return context.client.finish(NextResponse.json({ verification: serializeMongo(submission) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update verification." }, { status: 503 }));
  }
}
