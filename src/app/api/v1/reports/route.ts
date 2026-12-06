import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoReport } from "@/lib/mongodb/models";
import { sanitizePlainText } from "@/lib/security/sanitize";

const reportSchema = z.object({
  targetType: z.enum(["JOB", "USER", "MESSAGE", "PAYMENT"]),
  targetId: z.string().min(1).max(120),
  reason: z.string().trim().min(3).max(160),
  details: z.string().trim().max(1500).nullable().optional(),
});

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = reportSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check report details." }, { status: 400 }));
  }

  try {
    const now = new Date();
    const id = randomUUID();
    const report: MongoReport = {
      _id: id,
      id,
      reporter_id: context.user.id,
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      reason: sanitizePlainText(parsed.data.reason, 160),
      details: parsed.data.details ? sanitizePlainText(parsed.data.details, 1500) : null,
      status: "OPEN",
      resolution_notes: null,
      resolved_by: null,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    };
    await context.db.collection<MongoReport>("reports").insertOne(report);
    return context.client.finish(NextResponse.json({ report: serializeMongo(report) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not submit report." }, { status: 503 }));
  }
}
