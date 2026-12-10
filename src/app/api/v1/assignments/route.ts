import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext } from "@/lib/jobs/api";
import type {
  Assignment,
  AssignmentEvent,
  AttendanceRecord,
  Job,
  JobSchedule,
  PaymentRecord,
} from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    let query = context.db
      .from("assignments")
      .select("*")
      .order("selected_at", { ascending: false })
      .limit(100);

    if (context.profile.role === "worker") {
      query = query.eq("worker_id", context.user.id);
    } else if (context.profile.role === "employer") {
      query = query.eq("employer_id", context.user.id);
    }

    const { data: assignRows, error } = await query;
    if (error) throw error;

    const assignments = (assignRows ?? []) as Assignment[];
    const assignmentIds = assignments.map((a) => a.id);
    const jobIds = [...new Set(assignments.map((a) => a.job_id))];

    const [jobsRes, schedulesRes, attendanceRes, paymentsRes, reviewsRes, eventsRes] = await Promise.all([
      jobIds.length ? context.db.from("jobs").select("*").in("id", jobIds) : Promise.resolve({ data: [] }),
      jobIds.length ? context.db.from("job_schedules").select("*").in("job_id", jobIds) : Promise.resolve({ data: [] }),
      assignmentIds.length
        ? context.db.from("attendance_records").select("*").in("assignment_id", assignmentIds)
        : Promise.resolve({ data: [] }),
      assignmentIds.length
        ? context.db.from("payments").select("*").in("assignment_id", assignmentIds)
        : Promise.resolve({ data: [] }),
      assignmentIds.length
        ? context.db.from("reviews").select("assignment_id").in("assignment_id", assignmentIds).eq("reviewer_id", context.user.id)
        : Promise.resolve({ data: [] }),
      assignmentIds.length
        ? context.db
            .from("assignment_events")
            .select("*")
            .in("assignment_id", assignmentIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);

    const jobMap = new Map(((jobsRes.data ?? []) as Job[]).map((j) => [j.id, j]));
    const schedulesByJob = new Map<string, JobSchedule[]>();
    for (const s of (schedulesRes.data ?? []) as JobSchedule[]) {
      const list = schedulesByJob.get(s.job_id) ?? [];
      list.push(s);
      schedulesByJob.set(s.job_id, list);
    }
    const attendanceMap = new Map(((attendanceRes.data ?? []) as AttendanceRecord[]).map((a) => [a.assignment_id, a]));
    const paymentMap = new Map(((paymentsRes.data ?? []) as PaymentRecord[]).map((p) => [p.assignment_id, p]));
    const reviewedSet = new Set(((reviewsRes.data ?? []) as { assignment_id: string }[]).map((r) => r.assignment_id));
    const eventsByAssignment = new Map<string, AssignmentEvent[]>();
    for (const ev of (eventsRes.data ?? []) as AssignmentEvent[]) {
      const list = eventsByAssignment.get(ev.assignment_id) ?? [];
      list.push(ev);
      eventsByAssignment.set(ev.assignment_id, list);
    }

    const enriched = assignments.map((a) => {
      const job = jobMap.get(a.job_id);
      return {
        ...a,
        job_title_snapshot: a.job_title_snapshot ?? job?.title ?? "Shift",
        business_name_snapshot: a.business_name_snapshot ?? job?.business_name_snapshot ?? "Business",
        locality_snapshot: a.locality_snapshot ?? job?.locality ?? "",
        agreed_pay_amount: a.agreed_pay_amount ?? job?.pay_amount ?? null,
        payment_unit: a.payment_unit ?? job?.payment_unit ?? "PER_SHIFT",
        is_negotiable: a.is_negotiable ?? job?.is_negotiable ?? false,
        schedules: schedulesByJob.get(a.job_id) ?? [],
        attendance: attendanceMap.get(a.id) ?? null,
        payment: paymentMap.get(a.id) ?? null,
        has_reviewed: reviewedSet.has(a.id),
        events: eventsByAssignment.get(a.id) ?? [],
      };
    });

    return context.client.finish(NextResponse.json({ assignments: enriched }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load assignments." }, { status: 503 }));
  }
}
