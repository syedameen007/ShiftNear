import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";

const blockSchema = z.object({
  blockedId: z.string().min(1).max(120),
  reason: z.string().trim().max(240).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const { data, error } = await context.db
      .from("blocked_users")
      .select("*")
      .eq("blocker_id", context.user.id);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ blocks: data ?? [] }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load blocked users." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const parsed = blockSchema.safeParse(await readJson(request));
  if (!parsed.success || parsed.data.blockedId === context.user.id) {
    return context.client.finish(NextResponse.json({ error: "Choose a valid user to block." }, { status: 400 }));
  }

  try {
    const { data, error } = await context.db
      .from("blocked_users")
      .upsert(
        {
          blocker_id: context.user.id,
          blocked_id: parsed.data.blockedId,
          reason: parsed.data.reason ?? null,
        },
        { onConflict: "blocker_id,blocked_id" },
      )
      .select("*")
      .single();
    if (error) throw error;
    return context.client.finish(NextResponse.json({ block: data }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not block user." }, { status: 503 }));
  }
}

export async function DELETE(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  const blockedId = request.nextUrl.searchParams.get("blockedId");
  if (!blockedId) return context.client.finish(NextResponse.json({ error: "blockedId is required." }, { status: 400 }));

  try {
    const { error } = await context.db
      .from("blocked_users")
      .delete()
      .eq("blocker_id", context.user.id)
      .eq("blocked_id", blockedId);
    if (error) throw error;
    return context.client.finish(NextResponse.json({ ok: true }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not unblock user." }, { status: 503 }));
  }
}
