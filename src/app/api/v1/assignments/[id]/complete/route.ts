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
  MongoPayment,
  MongoWorkerProfile,
} from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

type Context = { params: Promise<{ id: string }> };

const completeSchema = z.object({
  notes: z.string().trim().max(500).optional(),
  amountDue: z.number().min(0).max(1_000_000).optional(),
});

export async function POST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = completeSchema.safeParse((await readJson(request)) ?? {});
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Invalid completion payload." }, { status: 400 }));
  }

  try {
    const assignment = await context.db.collection<MongoAssignment>("assignments").findOne({ _id: id, employer_id: context.user.id });
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    const nextStatus = nextAssignmentStatus(assignment.status, "complete", "employer");
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot complete an assignment in ${assignment.status} status.` }, { status: 409 }),
      );
    }

    const now = new Date();
    const updated = await context.db
      .collection<MongoAssignment>("assignments")
      .findOneAndUpdate(
        { _id: id, employer_id: context.user.id, status: assignment.status },
        { $set: { status: "COMPLETED", completed_at: now, checked_in_at: assignment.checked_in_at ?? now, updated_at: now } },
        { returnDocument: "after" },
      );
    if (!updated) return context.client.finish(NextResponse.json({ error: "Assignment changed. Refresh and try again." }, { status: 409 }));

    const recordId = randomUUID();
    const eventId = randomUUID();
    const paymentId = randomUUID();
    const amountDue = parsed.data.amountDue ?? assignment.agreed_pay_amount ?? 0;

    await Promise.all([
      context.db.collection<MongoAttendanceRecord>("attendance_records").updateOne(
        { assignment_id: id },
        {
          $setOnInsert: {
            _id: recordId,
            id: recordId,
            assignment_id: id,
            job_id: assignment.job_id,
            worker_id: assignment.worker_id,
            employer_id: assignment.employer_id,
            check_in_at: assignment.checked_in_at ?? now,
            created_at: now,
          },
          $set: {
            status: "COMPLETED",
            check_out_at: now,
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
        actor_role: "employer",
        event_type: "ASSIGNMENT_COMPLETED",
        from_status: assignment.status,
        to_status: "COMPLETED",
        note: parsed.data.notes ?? null,
        created_at: now,
      }),
      context.db.collection<MongoPayment>("payments").updateOne(
        { assignment_id: id },
        {
          $setOnInsert: {
            _id: paymentId,
            id: paymentId,
            assignment_id: id,
            job_id: assignment.job_id,
            worker_id: assignment.worker_id,
            employer_id: assignment.employer_id,
            amount_due: amountDue,
            amount_paid: 0,
            payment_method: "UPI",
            status: "PENDING",
            reference_note: null,
            paid_at: null,
            worker_confirmed_at: null,
            dispute_reason: null,
            created_at: now,
            updated_at: now,
          },
        },
        { upsert: true },
      ),
    ]);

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
      {
        $set: {
          "reliability.completed_assignments": reliability.completed_assignments,
          "reliability.score": reliability.score,
        },
      },
    );

    await createNotification(context.db, {
      userId: assignment.worker_id,
      type: "WORK_COMPLETED",
      title: `Work completed: ${assignment.job_title_snapshot ?? "Shift"}`,
      body: "Your shift has been marked complete. Track your payment and leave a verified review.",
      actionUrl: "/payments",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ assignment: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not complete assignment." }, { status: 503 }));
  }
}
