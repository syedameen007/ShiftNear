import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoNotificationPreferences } from "@/lib/mongodb/models";
import { defaultNotificationPreferences } from "@/lib/notifications/service";

const prefsSchema = z.object({
  job_matches: z.boolean().optional(),
  application_updates: z.boolean().optional(),
  messages: z.boolean().optional(),
  shift_reminders: z.boolean().optional(),
  vacancy_reminders: z.boolean().optional(),
  payments_and_reviews: z.boolean().optional(),
  push_enabled: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const doc = await context.db
      .collection<MongoNotificationPreferences>("notification_preferences")
      .findOne({ _id: context.user.id });
    return context.client.finish(
      NextResponse.json({ preferences: doc ? serializeMongo(doc) : defaultNotificationPreferences(context.user.id) }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load preferences." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = prefsSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Invalid notification preferences." }, { status: 400 }));
  }

  try {
    const now = new Date();
    const defaults = defaultNotificationPreferences(context.user.id);
    const updated = await context.db.collection<MongoNotificationPreferences>("notification_preferences").findOneAndUpdate(
      { _id: context.user.id },
      {
        $setOnInsert: {
          _id: context.user.id,
          user_id: context.user.id,
          job_matches: defaults.job_matches,
          application_updates: defaults.application_updates,
          messages: defaults.messages,
          shift_reminders: defaults.shift_reminders,
          vacancy_reminders: defaults.vacancy_reminders,
          payments_and_reviews: defaults.payments_and_reviews,
          push_enabled: defaults.push_enabled,
        },
        $set: { ...parsed.data, updated_at: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    return context.client.finish(NextResponse.json({ preferences: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save notification preferences." }, { status: 503 }));
  }
}
