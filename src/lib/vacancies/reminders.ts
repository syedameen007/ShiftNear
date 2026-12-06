import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { MongoJob, MongoReminderLog } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";

export type ReminderAction = "NONE" | "DAY_3" | "DAY_6" | "AUTO_PAUSE" | "EXPIRED";

const DAY_MS = 86_400_000;

export function getReminderCycleAnchor(job: Pick<MongoJob, "reminder_cycle_started_at" | "last_confirmed_at" | "published_at" | "created_at">): Date {
  return job.reminder_cycle_started_at ?? job.last_confirmed_at ?? job.published_at ?? job.created_at;
}

export function determineVacancyReminderAction(
  job: Pick<
    MongoJob,
    "status" | "vacancy_expires_at" | "application_deadline" | "reminder_cycle_started_at" | "last_confirmed_at" | "published_at" | "created_at" | "reminder_stage"
  >,
  now = new Date(),
): ReminderAction {
  if (job.status !== "ACTIVE") return "NONE";
  if (job.vacancy_expires_at <= now || job.application_deadline <= now) return "EXPIRED";

  const anchor = getReminderCycleAnchor(job);
  const elapsedDays = (now.getTime() - anchor.getTime()) / DAY_MS;
  const stage = job.reminder_stage ?? 0;

  if (elapsedDays >= 7 && stage >= 2) return "AUTO_PAUSE";
  if (elapsedDays >= 7 && stage < 2) return "DAY_6";
  if (elapsedDays >= 6 && stage < 2) return "DAY_6";
  if (elapsedDays >= 3 && stage < 1) return "DAY_3";
  return "NONE";
}

export async function processVacancyRemindersAndExpiry(db: Db, now = new Date()) {
  const jobsCollection = db.collection<MongoJob>("jobs");
  const logsCollection = db.collection<MongoReminderLog>("reminder_logs");
  const activeJobs = await jobsCollection.find({ status: "ACTIVE" }).toArray();

  const summary = {
    checked: activeJobs.length,
    day3Reminders: 0,
    day6Reminders: 0,
    autoPaused: 0,
    expired: 0,
    errors: 0,
  };

  for (const job of activeJobs) {
    const action = determineVacancyReminderAction(job, now);
    if (action === "NONE") continue;

    const anchor = getReminderCycleAnchor(job);
    const cycleKey = anchor.toISOString();

    try {
      const logId = randomUUID();
      if (action === "EXPIRED") {
        await logsCollection.insertOne({
          _id: logId,
          id: logId,
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: "EXPIRED",
          cycle_key: cycleKey,
          status: "EXPIRED",
          error_message: null,
          created_at: now,
        });
        await jobsCollection.updateOne(
          { _id: job.id, status: "ACTIVE" },
          { $set: { status: "EXPIRED", updated_at: now } },
        );
        summary.expired += 1;
        continue;
      }

      if (action === "DAY_3" || action === "DAY_6") {
        const nextStage = action === "DAY_3" ? 1 : 2;
        await logsCollection.insertOne({
          _id: logId,
          id: logId,
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: action,
          cycle_key: cycleKey,
          status: "SENT",
          error_message: null,
          created_at: now,
        });
        await jobsCollection.updateOne(
          { _id: job.id, status: "ACTIVE" },
          { $set: { reminder_stage: nextStage, updated_at: now } },
        );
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
        await logsCollection.insertOne({
          _id: logId,
          id: logId,
          job_id: job.id,
          employer_id: job.owner_id,
          reminder_type: "AUTO_PAUSE",
          cycle_key: cycleKey,
          status: "PAUSED",
          error_message: null,
          created_at: now,
        });
        await jobsCollection.updateOne(
          { _id: job.id, status: "ACTIVE" },
          { $set: { status: "PAUSED", reminder_stage: 3, updated_at: now } },
        );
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
    } catch (error: unknown) {
      const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: number }).code : undefined;
      if (code === 11000) continue;
      summary.errors += 1;
    }
  }

  return summary;
}
