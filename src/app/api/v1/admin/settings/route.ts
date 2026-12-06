import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoPlatformSettings } from "@/lib/mongodb/models";

const settingsSchema = z.object({
  launch_areas: z.array(z.string().trim().min(2).max(80)).min(1).max(20).optional(),
  auto_pause_day_1: z.number().int().min(1).max(14).optional(),
  auto_pause_day_2: z.number().int().min(2).max(21).optional(),
  auto_pause_cutoff_days: z.number().int().min(3).max(30).optional(),
  require_verified_to_publish: z.boolean().optional(),
  enable_mediated_payments: z.boolean().optional(),
});

const defaultSettings: Omit<MongoPlatformSettings, "updated_at"> = {
  _id: "default",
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
    const doc = await context.db.collection<MongoPlatformSettings>("platform_settings").findOne({ _id: "default" });
    return context.client.finish(
      NextResponse.json({ settings: serializeMongo(doc ?? { ...defaultSettings, updated_at: new Date() }) }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load platform settings." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = settingsSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Invalid platform settings." }, { status: 400 }));

  try {
    const now = new Date();
    const updated = await context.db.collection<MongoPlatformSettings>("platform_settings").findOneAndUpdate(
      { _id: "default" },
      {
        $setOnInsert: defaultSettings,
        $set: { ...parsed.data, updated_by: context.user.id, updated_at: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: "PLATFORM_SETTINGS_UPDATED",
      resourceType: "platform_settings",
      resourceId: "default",
    });
    return context.client.finish(NextResponse.json({ settings: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not save platform settings." }, { status: 503 }));
  }
}
