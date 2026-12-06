import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoNotification } from "@/lib/mongodb/models";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const col = context.db.collection<MongoNotification>("notifications");
    const [notifications, unreadCount] = await Promise.all([
      col.find({ user_id: context.user.id }).sort({ created_at: -1 }).limit(50).toArray(),
      col.countDocuments({ user_id: context.user.id, is_read: false }),
    ]);
    return context.client.finish(NextResponse.json({ notifications: serializeMongo(notifications), unreadCount }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load notifications." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const body = (await readJson(request)) as { notificationId?: string; markAll?: boolean } | null;

  try {
    const col = context.db.collection<MongoNotification>("notifications");
    const now = new Date();
    if (body?.markAll) {
      await col.updateMany({ user_id: context.user.id, is_read: false }, { $set: { is_read: true, read_at: now } });
    } else if (body?.notificationId) {
      await col.updateOne({ _id: body.notificationId, user_id: context.user.id }, { $set: { is_read: true, read_at: now } });
    } else {
      return context.client.finish(NextResponse.json({ error: "Specify notificationId or markAll." }, { status: 400 }));
    }
    const unreadCount = await col.countDocuments({ user_id: context.user.id, is_read: false });
    return context.client.finish(NextResponse.json({ ok: true, unreadCount }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update notifications." }, { status: 503 }));
  }
}
