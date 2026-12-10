import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import type { PlatformSettings } from "@/types/database";

const settingsSchema = z.object({
  launch_areas: z.array(z.string().trim().min(2).max(80)).min(1).max(20).optional(),
  auto_pause_day_1: z.number().int().min(1).max(14).optional(),
  auto_pause_day_2: z.number().int().min(2).max(21).optional(),
  auto_pause_cutoff_days: z.number().int().min(3).max(30).optional(),
  require_verified_to_publish: z.boolean().optional(),
  enable_mediated_payments: z.boolean().optional(),
});

const defaultSettings: Omit<PlatformSettings, "updated_at"> = {
  id: "default",
  launch_areas: ["Whitefield", "Marathahalli", "Brookefield"],
  auto_pause_day_1: 3,
  auto_pause_day_2: 6,
  auto_pause_cutoff_days: 7,
  require_verified_to_publish: false,
  enable_mediated_payments: false,
  updated_by: null,
};

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("platform_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();
    if (error) throw error;
    return context.client.finish(
      NextResponse.json({ settings: data ?? { ...defaultSettings, updated_at: new Date().toISOString() } }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load platform settings." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = settingsSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: "Invalid platform settings." }, { status: 400 }));
  }

  try {
    const { data: existing } = await context.db
      .from("platform_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    const { data: updated, error } = await context.db
      .from("platform_settings")
      .upsert(
        {
          ...defaultSettings,
          ...(existing ?? {}),
          ...parsed.data,
          id: "default",
          updated_by: context.user.id,
        },
        { onConflict: "id" },
      )
      .select("*")
      .single();

    if (error) throw error;

    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: "PLATFORM_SETTINGS_UPDATED",
      resourceType: "platform_settings",
      resourceId: "default",
    });

    return context.client.finish(NextResponse.json({ settings: updated }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save platform settings." }, { status: 503 }));
  }
}
