import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

type Context = { params: Promise<{ id: string }> };

const jobModerationSchema = z.object({
  status: z.enum(["ACTIVE", "UNDER_REVIEW", "CANCELLED", "PAUSED"]),
  notes: z.string().trim().max(400).optional(),
});

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = jobModerationSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Invalid moderation status." }, { status: 400 }));

  try {
    const { data: updated, error } = await context.db
      .from("jobs")
      .update({ status: parsed.data.status })
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!updated) return context.client.finish(NextResponse.json({ error: "Vacancy not found." }, { status: 404 }));

    await context.db.from("admin_actions").insert({
      admin_id: context.user.id,
      action_type: `JOB_STATUS_${parsed.data.status}`,
      target_type: "job",
      target_id: id,
      notes: parsed.data.notes ?? null,
    });

    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: `JOB_MODERATED_${parsed.data.status}`,
      resourceType: "job",
      resourceId: id,
    });

    return context.client.finish(NextResponse.json({ job: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not moderate vacancy." }, { status: 503 }));
  }
}
