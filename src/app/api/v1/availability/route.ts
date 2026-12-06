import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { availabilitySchema, hasAssignmentConflict } from "@/lib/availability/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAssignment, MongoJob, MongoWorkerAvailability } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  try {
    const entries = await context.db
      .collection<MongoWorkerAvailability>("worker_availability")
      .find({ worker_id: context.user.id })
      .sort({ kind: 1, date: 1, day_of_week: 1, start_time: 1 })
      .toArray();
    return context.client.finish(NextResponse.json({ availability: serializeMongo(entries) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load your availability calendar." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = availabilitySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your availability details." }, { status: 400 }));
  }

  try {
    const activeAssignments = await context.db
      .collection<MongoAssignment>("assignments")
      .find({ worker_id: context.user.id, status: { $in: ["SELECTED", "CONFIRMED", "CHECKED_IN"] } })
      .toArray();

    if (!parsed.data.isAvailable && activeAssignments.length > 0) {
      const jobIds = [...new Set(activeAssignments.map((a) => a.job_id))];
      const jobs = await context.db.collection<MongoJob>("jobs").find({ _id: { $in: jobIds } }).toArray();
      const confirmedShifts = jobs.flatMap((job) =>
        job.schedules
          .filter((s) => s.kind === "SPECIFIC" && s.start_at && s.end_at)
          .map((s) => ({ startAt: new Date(s.start_at!), endAt: new Date(s.end_at!) })),
      );
      if (hasAssignmentConflict(parsed.data, confirmedShifts)) {
        return context.client.finish(
          NextResponse.json(
            { error: "This unavailable window conflicts with a confirmed shift assignment." },
            { status: 409 },
          ),
        );
      }
    }

    const now = new Date();
    const id = randomUUID();
    const doc: MongoWorkerAvailability = {
      _id: id,
      id,
      worker_id: context.user.id,
      kind: parsed.data.kind,
      date: parsed.data.kind === "DATE" ? parsed.data.date ?? null : null,
      day_of_week: parsed.data.kind === "RECURRING" ? parsed.data.dayOfWeek ?? null : null,
      start_time: parsed.data.startTime,
      end_time: parsed.data.endTime,
      is_available: parsed.data.isAvailable,
      notes: parsed.data.notes ?? null,
      created_at: now,
      updated_at: now,
    };
    await context.db.collection<MongoWorkerAvailability>("worker_availability").insertOne(doc);
    return context.client.finish(NextResponse.json({ availability: serializeMongo(doc) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save availability entry." }, { status: 503 }));
  }
}
