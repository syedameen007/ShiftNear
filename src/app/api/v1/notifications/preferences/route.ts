import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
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
    const { data, error } = await context.db
      .from("notification_preferences")
      .select("*")
      .eq("user_id", context.user.id)
      .maybeSingle();

    if (error) throw error;
    return context.client.finish(
      NextResponse.json({ preferences: data ?? defaultNotificationPreferences(context.user.id) }),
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
    const defaults = defaultNotificationPreferences(context.user.id);
    const { data: existing } = await context.db
      .from("notification_preferences")
      .select("*")
      .eq("user_id", context.user.id)
      .maybeSingle();

    const { data: updated, error } = await context.db
      .from("notification_preferences")
      .upsert(
        {
          user_id: context.user.id,
          job_matches: existing?.job_matches ?? defaults.job_matches,
          application_updates: existing?.application_updates ?? defaults.application_updates,
          messages: existing?.messages ?? defaults.messages,
          shift_reminders: existing?.shift_reminders ?? defaults.shift_reminders,
          vacancy_reminders: existing?.vacancy_reminders ?? defaults.vacancy_reminders,
          payments_and_reviews: existing?.payments_and_reviews ?? defaults.payments_and_reviews,
          push_enabled: existing?.push_enabled ?? defaults.push_enabled,
          ...parsed.data,
        },
        { onConflict: "user_id" },
      )
      .select("*")
      .single();

    if (error) throw error;
    return context.client.finish(NextResponse.json({ preferences: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save notification preferences." }, { status: 503 }));
  }
}
