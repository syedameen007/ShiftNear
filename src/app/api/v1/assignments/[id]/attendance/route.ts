import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeReliabilityScore, nextAssignmentStatus } from "@/lib/assignments/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import type { Assignment, WorkerProfile } from "@/types/database";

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
    const { data: assignRow, error: fetchErr } = await context.db
      .from("assignments")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    const assignment = assignRow as Assignment | null;
    if (!assignment) return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));

    const isParty = assignment.worker_id === context.user.id || assignment.employer_id === context.user.id;
    if (!isParty) return context.client.finish(NextResponse.json({ error: "Access denied." }, { status: 403 }));

    const nextStatus = nextAssignmentStatus(assignment.status, parsed.data.action, context.profile.role);
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot record ${parsed.data.action} from ${assignment.status}.` }, { status: 409 }),
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await context.db
      .from("assignments")
      .update({
        status: nextStatus,
        ...(nextStatus === "CHECKED_IN" ? { checked_in_at: nowIso } : { no_show_at: nowIso }),
      })
      .eq("id", id)
      .eq("status", assignment.status)
      .select("*")
      .maybeSingle();

    if (updErr) throw updErr;
    if (!updated) {
      return context.client.finish(NextResponse.json({ error: "Assignment changed. Refresh and try again." }, { status: 409 }));
    }

    await Promise.all([
      context.db.from("attendance_records").upsert(
        {
          assignment_id: id,
          job_id: assignment.job_id,
          worker_id: assignment.worker_id,
          employer_id: assignment.employer_id,
          status: nextStatus === "CHECKED_IN" ? "CHECKED_IN" : "NO_SHOW",
          check_in_at: nextStatus === "CHECKED_IN" ? nowIso : null,
          check_out_at: null,
          recorded_by: context.user.id,
          notes: parsed.data.notes ?? null,
        },
        { onConflict: "assignment_id" },
      ),
      context.db.from("assignment_events").insert({
        assignment_id: id,
        job_id: assignment.job_id,
        actor_id: context.user.id,
        actor_role: context.profile.role,
        event_type: nextStatus === "CHECKED_IN" ? "ATTENDANCE_CHECK_IN" : "ATTENDANCE_NO_SHOW",
        from_status: assignment.status,
        to_status: nextStatus,
        note: parsed.data.notes ?? null,
      }),
    ]);

    if (nextStatus === "NO_SHOW") {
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

    return context.client.finish(NextResponse.json({ assignment: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not record attendance." }, { status: 503 }));
  }
}
