import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { MongoNotification, MongoNotificationPreferences } from "@/lib/mongodb/models";
import type { NotificationPreferences, NotificationType } from "@/types/database";

export function defaultNotificationPreferences(userId: string): NotificationPreferences {
  return {
    user_id: userId,
    job_matches: true,
    application_updates: true,
    messages: true,
    shift_reminders: true,
    vacancy_reminders: true,
    payments_and_reviews: true,
    push_enabled: false,
    updated_at: new Date().toISOString(),
  };
}

export function isNotificationAllowedByPreferences(
  type: NotificationType,
  prefs: Pick<
    NotificationPreferences,
    "job_matches" | "application_updates" | "messages" | "shift_reminders" | "vacancy_reminders" | "payments_and_reviews"
  >,
): boolean {
  switch (type) {
    case "MATCHING_JOB":
      return prefs.job_matches;
    case "APPLICATION_SUBMITTED":
    case "APPLICATION_VIEWED":
    case "APPLICATION_SHORTLISTED":
    case "APPLICATION_SELECTED":
    case "APPLICATION_REJECTED":
    case "APPLICATION_WITHDRAWN":
      return prefs.application_updates;
    case "EMPLOYER_MESSAGE":
    case "WORKER_MESSAGE":
      return prefs.messages;
    case "SHIFT_REMINDER":
    case "AVAILABILITY_CONFIRMED":
    case "WORKER_CHECKED_IN":
    case "WORK_COMPLETED":
      return prefs.shift_reminders;
    case "VACANCY_REMINDER":
    case "VACANCY_AUTO_PAUSED":
      return prefs.vacancy_reminders;
    case "PAYMENT_UPDATED":
    case "VERIFICATION_UPDATED":
      return prefs.payments_and_reviews;
    default:
      return true;
  }
}

export async function createNotification(
  db: Db,
  params: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    actionUrl?: string | null;
    metadata?: Record<string, unknown>;
    dedupeKey?: string;
  },
): Promise<{ created: boolean; id?: string }> {
  const prefsDoc = await db
    .collection<MongoNotificationPreferences>("notification_preferences")
    .findOne({ _id: params.userId });
  const prefs = prefsDoc ?? defaultNotificationPreferences(params.userId);
  if (!isNotificationAllowedByPreferences(params.type, prefs)) {
    return { created: false };
  }

  const now = new Date();
  const id = randomUUID();
  const doc: MongoNotification = {
    _id: id,
    id,
    user_id: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    action_url: params.actionUrl ?? null,
    metadata: params.metadata,
    is_read: false,
    read_at: null,
    dedupe_key: params.dedupeKey ?? null,
    created_at: now,
  };

  try {
    await db.collection<MongoNotification>("notifications").insertOne(doc);
    return { created: true, id };
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: number }).code : undefined;
    if (code === 11000) return { created: false };
    throw error;
  }
}
