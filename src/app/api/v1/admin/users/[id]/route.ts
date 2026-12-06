import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAdminAction, MongoProfile } from "@/lib/mongodb/models";

type Context = { params: Promise<{ id: string }> };

const userModerationSchema = z.object({
  action: z.enum(["suspend", "reinstate"]),
  reason: z.string().trim().max(300).optional(),
});

export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request, "admin", { allowIncompleteOnboarding: true });
  if ("response" in context) return context.response;
  const parsed = userModerationSchema.safeParse(await readJson(request));
  if (!parsed.success) return context.client.finish(NextResponse.json({ error: "Choose suspend or reinstate." }, { status: 400 }));
  if (id === context.user.id) return context.client.finish(NextResponse.json({ error: "Cannot moderate your own admin account." }, { status: 409 }));

  try {
    const suspend = parsed.data.action === "suspend";
    const now = new Date();
    const updated = await context.db.collection<MongoProfile>("profiles").findOneAndUpdate(
      { _id: id },
      {
        $set: {
          is_suspended: suspend,
          suspended_reason: suspend ? parsed.data.reason ?? "Suspended by ShiftNear moderation." : null,
          updated_at: now.toISOString(),
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) return context.client.finish(NextResponse.json({ error: "User not found." }, { status: 404 }));

    await context.db.collection<MongoAdminAction>("admin_actions").insertOne({
      _id: randomUUID(),
      id: randomUUID(),
      admin_id: context.user.id,
      action_type: suspend ? "USER_SUSPENDED" : "USER_REINSTATED",
      target_type: "user",
      target_id: id,
      notes: parsed.data.reason ?? null,
      created_at: now,
    });
    await recordAuditLog(context.db, {
      actorId: context.user.id,
      actorRole: "admin",
      action: suspend ? "USER_SUSPENDED" : "USER_REINSTATED",
      resourceType: "profile",
      resourceId: id,
      details: { reason: parsed.data.reason ?? null },
    });

    return context.client.finish(NextResponse.json({ user: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update user status." }, { status: 503 }));
  }
}
