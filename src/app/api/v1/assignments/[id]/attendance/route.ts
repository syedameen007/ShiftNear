import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeReliabilityScore, nextAssignmentStatus } from "@/lib/assignments/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type {
  MongoAssignment,
  MongoAssignmentEvent,
  MongoAttendanceRecord,
  MongoWorkerProfile,
} from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

type Context = { params: Promise<{ id: string }> };

const attendanceSchema = z.object({
  action: z.enum(["check_in", "no_show"]),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = attendanceSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Choose check_in or no_show." }, { status: 400 }));
  }

  try {
    const assignment = await context.db.collection<MongoAssignment>("assignments").findOne({ _id: id });
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    const isParty = assignment.worker_id === context.user.id || assignment.employer_id === context.user.id;
    if (!isParty) return context.client.finish(NextResponse.json({ error: "Access denied." }, { status: 403 }));

    const nextStatus = nextAssignmentStatus(assignment.status, parsed.data.action, context.profile.role);
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot record ${parsed.data.action} from ${assignment.status}.` }, { status: 409 }),
      );
    }

    const now = new Date();
    const updated = await context.db.collection<MongoAssignment>("assignments").findOneAndUpdate(
      { _id: id, status: assignment.status },
      {
        $set: {
          status: nextStatus,
          ...(nextStatus === "CHECKED_IN" ? { checked_in_at: now } : { no_show_at: now }),
          updated_at: now,
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) return context.client.finish(NextResponse.json({ error: "Assignment changed. Refresh and try again." }, { status: 409 }));

    const recordId = randomUUID();
    const eventId = randomUUID();
    await Promise.all([
      context.db.collection<MongoAttendanceRecord>("attendance_records").updateOne(
        { assignment_id: id },
        {
          $setOnInsert: { _id: recordId, id: recordId, assignment_id: id, job_id: assignment.job_id, worker_id: assignment.worker_id, employer_id: assignment.employer_id, created_at: now },
          $set: {
            status: nextStatus === "CHECKED_IN" ? "CHECKED_IN" : "NO_SHOW",
            ...(nextStatus === "CHECKED_IN" ? { check_in_at: now } : { check_in_at: null }),
            check_out_at: null,
            recorded_by: context.user.id,
            notes: parsed.data.notes ?? null,
            updated_at: now,
          },
        },
        { upsert: true },
      ),
      context.db.collection<MongoAssignmentEvent>("assignment_events").insertOne({
        _id: eventId,
        id: eventId,
        assignment_id: id,
        job_id: assignment.job_id,
        actor_id: context.user.id,
        actor_role: context.profile.role,
        event_type: nextStatus === "CHECKED_IN" ? "ATTENDANCE_CHECK_IN" : "ATTENDANCE_NO_SHOW",
        from_status: assignment.status,
        to_status: nextStatus,
        note: parsed.data.notes ?? null,
        created_at: now,
      }),
    ]);

    if (nextStatus === "NO_SHOW") {
      const workerAssignments = await context.db
        .collection<MongoAssignment>("assignments")
        .find({ worker_id: assignment.worker_id })
        .toArray();
      const reliability = computeReliabilityScore({
        completedAssignments: workerAssignments.filter((a) => a.status === "COMPLETED").length,
        noShows: workerAssignments.filter((a) => a.status === "NO_SHOW").length,
        cancellations: workerAssignments.filter((a) => a.status === "CANCELLED").length,
        disputes: workerAssignments.filter((a) => a.status === "DISPUTED").length,
        averageRating: null,
      });
      await context.db.collection<MongoWorkerProfile>("worker_profiles").updateOne(
        { _id: assignment.worker_id },
        { $set: { "reliability.no_shows": reliability.no_shows, "reliability.score": reliability.score } },
      );
    }

    if (nextStatus === "CHECKED_IN") {
      await createNotification(context.db, {
        userId: assignment.employer_id,
        type: "WORKER_CHECKED_IN",
        title: `Checked in: ${assignment.worker_name_snapshot ?? "Worker"}`,
        body: `Attendance recorded for ${assignment.job_title_snapshot ?? "shift"}.`,
        actionUrl: "/employer/assignments",
      }).catch(() => undefined);
    }

    return context.client.finish(NextResponse.json({ assignment: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not record attendance." }, { status: 503 }));
  }
}
