import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeReliabilityScore, nextAssignmentStatus } from "@/lib/assignments/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Assignment, WorkerProfile } from "@/types/database";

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
    const { data: assignRow, error: fetchErr } = await context.db
      .from("assignments")
      .select("*")
      .eq("id", id)
      .eq("employer_id", context.user.id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    const assignment = assignRow as Assignment | null;
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    const nextStatus = nextAssignmentStatus(assignment.status, "complete", "employer");
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot complete an assignment in ${assignment.status} status.` }, { status: 409 }),
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await context.db
      .from("assignments")
      .update({
        status: "COMPLETED",
        completed_at: nowIso,
        checked_in_at: assignment.checked_in_at ?? nowIso,
      })
      .eq("id", id)
      .eq("employer_id", context.user.id)
      .eq("status", assignment.status)
      .select("*")
      .maybeSingle();

    if (updErr) throw updErr;
    if (!updated) {
      return context.client.finish(NextResponse.json({ error: "Assignment changed. Refresh and try again." }, { status: 409 }));
    }

    const amountDue = parsed.data.amountDue ?? assignment.agreed_pay_amount ?? 0;

    await Promise.all([
      context.db.from("attendance_records").upsert(
        {
          assignment_id: id,
          job_id: assignment.job_id,
          worker_id: assignment.worker_id,
          employer_id: assignment.employer_id,
          status: "COMPLETED",
          check_in_at: assignment.checked_in_at ?? nowIso,
          check_out_at: nowIso,
          recorded_by: context.user.id,
          notes: parsed.data.notes ?? null,
        },
        { onConflict: "assignment_id" },
      ),
      context.db.from("assignment_events").insert({
        assignment_id: id,
        job_id: assignment.job_id,
        actor_id: context.user.id,
        actor_role: "employer",
        event_type: "ASSIGNMENT_COMPLETED",
        from_status: assignment.status,
        to_status: "COMPLETED",
        note: parsed.data.notes ?? null,
      }),
      context.db.from("payments").upsert(
        {
          assignment_id: id,
          job_id: assignment.job_id,
          worker_id: assignment.worker_id,
          employer_id: assignment.employer_id,
          amount_due: amountDue,
          amount_paid: 0,
          payment_method: "UPI",
          status: "PENDING",
        },
        { onConflict: "assignment_id", ignoreDuplicates: true },
      ),
    ]);

    const [{ data: workerAssignments }, { data: workerRow }] = await Promise.all([
      context.db.from("assignments").select("status").eq("worker_id", assignment.worker_id),
      context.db.from("worker_profiles").select("reliability").eq("id", assignment.worker_id).maybeSingle(),
    ]);
    const rows = (workerAssignments ?? []) as Pick<Assignment, "status">[];
    const currentRel = (workerRow as Pick<WorkerProfile, "reliability"> | null)?.reliability;
    const reliability = computeReliabilityScore({
      completedAssignments: rows.filter((a) => a.status === "COMPLETED").length,
      noShows: rows.filter((a) => a.status === "NO_SHOW").length,
      cancellations: rows.filter((a) => a.status === "CANCELLED").length,
      disputes: rows.filter((a) => a.status === "DISPUTED").length,
      averageRating: currentRel?.average_rating ?? null,
    });
    await context.db
      .from("worker_profiles")
      .update({
        reliability: {
          ...(currentRel ?? {}),
          ...reliability,
          review_count: currentRel?.review_count ?? 0,
        },
      })
      .eq("id", assignment.worker_id);

    await createNotification(context.db, {
      userId: assignment.worker_id,
      type: "WORK_COMPLETED",
      title: `Work completed: ${assignment.job_title_snapshot ?? "Shift"}`,
      body: "Your shift has been marked complete. Track your payment and leave a verified review.",
      actionUrl: "/payments",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ assignment: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not complete assignment." }, { status: 503 }));
  }
}
