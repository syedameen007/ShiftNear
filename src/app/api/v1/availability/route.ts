import { NextRequest, NextResponse } from "next/server";
import { availabilitySchema, hasAssignmentConflict } from "@/lib/availability/rules";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import type { Assignment, JobSchedule } from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("worker_availability")
      .select("*")
      .eq("worker_id", context.user.id)
      .order("kind", { ascending: true })
      .order("date", { ascending: true })
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true });

    if (error) throw error;
    return context.client.finish(NextResponse.json({ availability: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load your availability calendar." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "worker");
  if ("response" in context) return context.response;
  const parsed = availabilitySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your availability details." }, { status: 400 }),
    );
  }

  try {
    const { data: activeRows, error: assignErr } = await context.db
      .from("assignments")
      .select("job_id")
      .eq("worker_id", context.user.id)
      .in("status", ["SELECTED", "CONFIRMED", "CHECKED_IN"]);
    if (assignErr) throw assignErr;

    const activeAssignments = (activeRows ?? []) as Pick<Assignment, "job_id">[];
    if (!parsed.data.isAvailable && activeAssignments.length > 0) {
      const jobIds = [...new Set(activeAssignments.map((a) => a.job_id))];
      const { data: scheduleRows } = await context.db
        .from("job_schedules")
        .select("*")
        .in("job_id", jobIds)
        .eq("kind", "SPECIFIC");

      const confirmedShifts = ((scheduleRows ?? []) as JobSchedule[])
        .filter((s) => s.start_at && s.end_at)
        .map((s) => ({ startAt: new Date(s.start_at!), endAt: new Date(s.end_at!) }));

      if (hasAssignmentConflict(parsed.data, confirmedShifts)) {
        return context.client.finish(
          NextResponse.json(
            { error: "This unavailable window conflicts with a confirmed shift assignment." },
            { status: 409 },
          ),
        );
      }
    }

    const { data: doc, error: insErr } = await context.db
      .from("worker_availability")
      .insert({
        worker_id: context.user.id,
        kind: parsed.data.kind,
        date: parsed.data.kind === "DATE" ? parsed.data.date ?? null : null,
        day_of_week: parsed.data.kind === "RECURRING" ? parsed.data.dayOfWeek ?? null : null,
        start_time: parsed.data.startTime,
        end_time: parsed.data.endTime,
        is_available: parsed.data.isAvailable,
        notes: parsed.data.notes ?? null,
      })
      .select("*")
      .single();

    if (insErr) throw insErr;
    return context.client.finish(NextResponse.json({ availability: doc }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save availability entry." }, { status: 503 }));
  }
}
