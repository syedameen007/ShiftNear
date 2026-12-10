import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

const resolveReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ reports: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reports." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = resolveReportSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Invalid report action." }, { status: 400 }));
  }

  try {
    const nowIso = new Date().toISOString();
    const { data: updated, error } = await context.db
      .from("reports")
      .update({
        status: parsed.data.status,
        resolution_notes: parsed.data.resolutionNotes ?? null,
        resolved_by: context.user.id,
        resolved_at: parsed.data.status === "RESOLVED" || parsed.data.status === "DISMISSED" ? nowIso : null,
      })
      .eq("id", parsed.data.reportId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!updated) return context.client.finish(NextResponse.json({ error: "Report not found." }, { status: 404 }));

    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: `REPORT_${parsed.data.status}`,
      resourceType: "report",
      resourceId: parsed.data.reportId,
    });

    return context.client.finish(NextResponse.json({ report: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update report." }, { status: 503 }));
  }
}
