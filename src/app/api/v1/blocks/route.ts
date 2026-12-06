import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoBlockedUser } from "@/lib/mongodb/models";

const blockSchema = z.object({
  blockedId: z.string().min(1).max(120),
  reason: z.string().trim().max(240).optional(),
});

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;
  try {
    const blocks = await context.db.collection<MongoBlockedUser>("blocked_users").find({ blocker_id: context.user.id }).toArray();
    return context.client.finish(NextResponse.json({ blocks: serializeMongo(blocks) }));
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
    const id = randomUUID();
    const doc = await context.db.collection<MongoBlockedUser>("blocked_users").findOneAndUpdate(
      { blocker_id: context.user.id, blocked_id: parsed.data.blockedId },
      {
        $setOnInsert: {
          _id: id,
          id,
          blocker_id: context.user.id,
          blocked_id: parsed.data.blockedId,
          reason: parsed.data.reason ?? null,
          created_at: new Date(),
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return context.client.finish(NextResponse.json({ block: serializeMongo(doc) }, { status: 201 }));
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
    await context.db.collection<MongoBlockedUser>("blocked_users").deleteOne({ blocker_id: context.user.id, blocked_id: blockedId });
    return context.client.finish(NextResponse.json({ ok: true }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not unblock user." }, { status: 503 }));
  }
}
