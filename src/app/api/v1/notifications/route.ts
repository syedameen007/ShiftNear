import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;

  try {
    const [{ data: notifications, error: listErr }, { count: unreadCount, error: countErr }] = await Promise.all([
      context.db
        .from("notifications")
        .select("*")
        .eq("user_id", context.user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      context.db
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.user.id)
        .eq("is_read", false),
    ]);

    if (listErr) throw listErr;
    if (countErr) throw countErr;
    return context.client.finish(
      NextResponse.json({ notifications: notifications ?? [], unreadCount: unreadCount ?? 0 }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load notifications." }, { status: 503 }));
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getJobApiContext(request, undefined, { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const body = (await readJson(request)) as { notificationId?: string; markAll?: boolean } | null;

  try {
    const nowIso = new Date().toISOString();
    if (body?.markAll) {
      await context.db
        .from("notifications")
        .update({ is_read: true, read_at: nowIso })
        .eq("user_id", context.user.id)
        .eq("is_read", false);
    } else if (body?.notificationId) {
      await context.db
        .from("notifications")
        .update({ is_read: true, read_at: nowIso })
        .eq("id", body.notificationId)
        .eq("user_id", context.user.id);
    } else {
      return context.client.finish(NextResponse.json({ error: "Specify notificationId or markAll." }, { status: 400 }));
    }

    const { count: unreadCount } = await context.db
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.user.id)
      .eq("is_read", false);

    return context.client.finish(NextResponse.json({ ok: true, unreadCount: unreadCount ?? 0 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update notifications." }, { status: 503 }));
  }
}
