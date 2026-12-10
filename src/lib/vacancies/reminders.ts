import type { SupabaseClient } from "@supabase/supabase-js";
import type { Job } from "@/types/database";
import { createNotification } from "@/lib/notifications/service";

export type ReminderAction = "NONE" | "DAY_3" | "DAY_6" | "AUTO_PAUSE" | "EXPIRED";

const DAY_MS = 86_400_000;

type DateLike = string | Date;

export function getReminderCycleAnchor(job: {
  reminder_cycle_started_at?: DateLike | null;
  last_confirmed_at?: DateLike | null;
  published_at?: DateLike | null;
  created_at: DateLike;
}): Date {
  const raw = job.reminder_cycle_started_at ?? job.last_confirmed_at ?? job.published_at ?? job.created_at;
  return raw instanceof Date ? raw : new Date(raw);
}

export function determineVacancyReminderAction(
  job: {
    status: Job["status"];
    vacancy_expires_at: DateLike;
    application_deadline: DateLike;
    reminder_cycle_started_at?: DateLike | null;
    last_confirmed_at?: DateLike | null;
    published_at?: DateLike | null;
    created_at: DateLike;
    reminder_stage?: number;
  },
  now = new Date(),
): ReminderAction {
  if (job.status !== "ACTIVE") return "NONE";
  if (new Date(job.vacancy_expires_at) <= now || new Date(job.application_deadline) <= now) {
    return "EXPIRED";
  }

  const anchor = getReminderCycleAnchor(job);
  const elapsedDays = (now.getTime() - anchor.getTime()) / DAY_MS;
  const stage = job.reminder_stage ?? 0;

  if (elapsedDays >= 7 && stage >= 2) return "AUTO_PAUSE";
  if (elapsedDays >= 7 && stage < 2) return "DAY_6";
  if (elapsedDays >= 6 && stage < 2) return "DAY_6";
  if (elapsedDays >= 3 && stage < 1) return "DAY_3";
  return "NONE";
}

export async function processVacancyRemindersAndExpiry(db: SupabaseClient, now = new Date()) {
  const { data: activeJobs, error } = await db
    .from("jobs")
    .select("*")
    .eq("status", "ACTIVE");

  if (error) throw error;

  const jobs = (activeJobs ?? []) as Job[];
  const summary = {
    checked: jobs.length,
    day3Reminders: 0,
    day6Reminders: 0,
    autoPaused: 0,
    expired: 0,
    errors: 0,
  };

  for (const job of jobs) {
    const action = determineVacancyReminderAction(job, now);
    if (action === "NONE") continue;

    const anchor = getReminderCycleAnchor(job);
    const cycleKey = anchor.toISOString();

    try {
      if (action === "EXPIRED") {
        const { error: logErr } = await db.from("reminder_logs").insert({
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: "EXPIRED",
          cycle_key: cycleKey,
          status: "EXPIRED",
          error_message: null,
        });
        if (logErr) {
          if (logErr.code === "23505") continue;
          throw logErr;
        }
        await db
          .from("jobs")
          .update({ status: "EXPIRED" })
          .eq("id", job.id)
          .eq("status", "ACTIVE");
        summary.expired += 1;
        continue;
      }

      if (action === "DAY_3" || action === "DAY_6") {
        const nextStage = action === "DAY_3" ? 1 : 2;
        const { error: logErr } = await db.from("reminder_logs").insert({
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: action,
          cycle_key: cycleKey,
          status: "SENT",
          error_message: null,
        });
        if (logErr) {
          if (logErr.code === "23505") continue;
          throw logErr;
        }
        await db
          .from("jobs")
          .update({ reminder_stage: nextStage })
          .eq("id", job.id)
          .eq("status", "ACTIVE");

        await createNotification(db, {
          userId: job.owner_id,
          type: "VACANCY_REMINDER",
          title: action === "DAY_3" ? `Confirm vacancy: ${job.title}` : `Final reminder: ${job.title}`,
          body:
            action === "DAY_3"
              ? "Please confirm this vacancy is still open so workers know it is active."
              : "Confirm this vacancy within 24 hours or it will automatically pause to protect worker trust.",
          actionUrl: "/employer/jobs",
          dedupeKey: `vacancy-reminder:${job.id}:${action}:${cycleKey}`,
        });
        if (action === "DAY_3") summary.day3Reminders += 1;
        else summary.day6Reminders += 1;
        continue;
      }

      if (action === "AUTO_PAUSE") {
        const { error: logErr } = await db.from("reminder_logs").insert({
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: "AUTO_PAUSE",
          cycle_key: cycleKey,
          status: "PAUSED",
          error_message: null,
        });
        if (logErr) {
          if (logErr.code === "23505") continue;
          throw logErr;
        }
        await db
          .from("jobs")
          .update({ status: "PAUSED", reminder_stage: 3 })
          .eq("id", job.id)
          .eq("status", "ACTIVE");

        await createNotification(db, {
          userId: job.owner_id,
          type: "VACANCY_AUTO_PAUSED",
          title: `Vacancy auto-paused: ${job.title}`,
          body: "No confirmation was received after two reminders. Existing applicants remain accessible and you can reactivate anytime.",
          actionUrl: "/employer/jobs",
          dedupeKey: `vacancy-autopause:${job.id}:${cycleKey}`,
        });
        summary.autoPaused += 1;
      }
    } catch {
      summary.errors += 1;
    }
  }

  return summary;
}
