import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoReport } from "@/lib/mongodb/models";

const resolveReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  try {
    const reports = await context.db.collection<MongoReport>("reports").find({}).sort({ created_at: -1 }).limit(100).toArray();
    return context.client.finish(NextResponse.json({ reports: serializeMongo(reports) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load reports." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = resolveReportSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Invalid report action." }, { status: 400 }));

  try {
    const now = new Date();
    const updated = await context.db.collection<MongoReport>("reports").findOneAndUpdate(
      { _id: parsed.data.reportId },
      {
        $set: {
          status: parsed.data.status,
          resolution_notes: parsed.data.resolutionNotes ?? null,
          resolved_by: context.user.id,
          resolved_at: parsed.data.status === "RESOLVED" || parsed.data.status === "DISMISSED" ? now : null,
          updated_at: now,
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) return context.client.finish(NextResponse.json({ error: "Report not found." }, { status: 404 }));

    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: `REPORT_${parsed.data.status}`,
      resourceType: "report",
      resourceId: parsed.data.reportId,
    });
    return context.client.finish(NextResponse.json({ report: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update report." }, { status: 503 }));
  }
}
