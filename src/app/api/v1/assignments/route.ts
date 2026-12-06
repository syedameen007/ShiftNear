import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAssignment, MongoAssignmentEvent, MongoAttendanceRecord, MongoJob, MongoPayment, MongoReview } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const filter =
      context.profile.role === "worker"
        ? { worker_id: context.user.id }
        : context.profile.role === "employer"
          ? { employer_id: context.user.id }
          : {};

    const assignments = await context.db
      .collection<MongoAssignment>("assignments")
      .find(filter)
      .sort({ selected_at: -1 })
      .limit(100)
      .toArray();

    const assignmentIds = assignments.map((a) => a.id);
    const jobIds = [...new Set(assignments.map((a) => a.job_id))];

    const [jobs, attendance, payments, reviews, events] = await Promise.all([
      jobIds.length ? context.db.collection<MongoJob>("jobs").find({ _id: { $in: jobIds } }).toArray() : [],
      assignmentIds.length ? context.db.collection<MongoAttendanceRecord>("attendance_records").find({ assignment_id: { $in: assignmentIds } }).toArray() : [],
      assignmentIds.length ? context.db.collection<MongoPayment>("payments").find({ assignment_id: { $in: assignmentIds } }).toArray() : [],
      assignmentIds.length ? context.db.collection<MongoReview>("reviews").find({ assignment_id: { $in: assignmentIds }, reviewer_id: context.user.id }).toArray() : [],
      assignmentIds.length ? context.db.collection<MongoAssignmentEvent>("assignment_events").find({ assignment_id: { $in: assignmentIds } }).sort({ created_at: 1 }).toArray() : [],
    ]);

    const jobMap = new Map(jobs.map((j) => [j.id, j]));
    const attendanceMap = new Map(attendance.map((a) => [a.assignment_id, a]));
    const paymentMap = new Map(payments.map((p) => [p.assignment_id, p]));
    const reviewedSet = new Set(reviews.map((r) => r.assignment_id));
    const eventsByAssignment = new Map<string, MongoAssignmentEvent[]>();
    for (const ev of events) {
      const list = eventsByAssignment.get(ev.assignment_id) ?? [];
      list.push(ev);
      eventsByAssignment.set(ev.assignment_id, list);
    }

    const enriched = assignments.map((a) => {
      const job = jobMap.get(a.job_id);
      return serializeMongo({
        ...a,
        job_title_snapshot: a.job_title_snapshot ?? job?.title ?? "Shift",
        business_name_snapshot: a.business_name_snapshot ?? job?.business_name_snapshot ?? "Business",
        locality_snapshot: a.locality_snapshot ?? job?.locality ?? "",
        agreed_pay_amount: a.agreed_pay_amount ?? job?.pay_amount ?? null,
        payment_unit: a.payment_unit ?? job?.payment_unit ?? "PER_SHIFT",
        is_negotiable: a.is_negotiable ?? job?.is_negotiable ?? false,
        schedules: job?.schedules ?? [],
        attendance: attendanceMap.get(a.id) ?? null,
        payment: paymentMap.get(a.id) ?? null,
        has_reviewed: reviewedSet.has(a.id),
        events: eventsByAssignment.get(a.id) ?? [],
      });
    });

    return context.client.finish(NextResponse.json({ assignments: enriched }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load assignments." }, { status: 503 }));
  }
}
