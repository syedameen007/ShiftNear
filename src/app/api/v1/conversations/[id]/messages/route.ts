import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoBlockedUser, MongoConversation, MongoMessage } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";

type Context = { params: Promise<{ id: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const sendMessageSchema = z.object({
  body: z.string().trim().min(1, "Enter a message.").max(2000),
  attachmentName: z.string().trim().max(120).nullable().optional(),
});

export async function GET(request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const conversation = await context.db.collection<MongoConversation>("conversations").findOne({ _id: id });
    if (!conversation) return context.client.finish(NextResponse.json({ error: "Conversation not found." }, { status: 404 }));

    const isParticipant =
      conversation.worker_id === context.user.id ||
      conversation.employer_id === context.user.id ||
      context.profile.role === "admin";
    if (!isParticipant) {
      return context.client.finish(NextResponse.json({ error: "You do not have access to this conversation." }, { status: 403 }));
    }

    const messages = await context.db
      .collection<MongoMessage>("messages")
      .find({ conversation_id: id })
      .sort({ created_at: 1 })
      .limit(200)
      .toArray();

    if (conversation.worker_id === context.user.id || conversation.employer_id === context.user.id) {
      const unreadField = conversation.worker_id === context.user.id ? "worker_unread_count" : "employer_unread_count";
      await Promise.all([
        context.db.collection<MongoMessage>("messages").updateMany(
          { conversation_id: id, sender_id: { $ne: context.user.id }, read_by: { $ne: context.user.id } },
          { $addToSet: { read_by: context.user.id } },
        ),
        context.db.collection<MongoConversation>("conversations").updateOne({ _id: id }, { $set: { [unreadField]: 0 } }),
      ]);
    }

    return context.client.finish(
      NextResponse.json({ conversation: serializeMongo(conversation), messages: serializeMongo(messages) }),
    );
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load messages." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  const rate = checkRateLimit(`msg:${context.user.id}`, 30, 60_000);
  if (!rate.allowed) {
    return context.client.finish(NextResponse.json({ error: "Too many messages sent. Please wait a moment." }, { status: 429 }));
  }

  const parsed = sendMessageSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 }));
  }

  try {
    const conversation = await context.db.collection<MongoConversation>("conversations").findOne({ _id: id });
    if (!conversation) return context.client.finish(NextResponse.json({ error: "Conversation not found." }, { status: 404 }));

    const isWorker = conversation.worker_id === context.user.id;
    const isEmployer = conversation.employer_id === context.user.id;
    if (!isWorker && !isEmployer) {
      return context.client.finish(NextResponse.json({ error: "You cannot post in this conversation." }, { status: 403 }));
    }

    const otherUserId = isWorker ? conversation.employer_id : conversation.worker_id;
    const block = await context.db.collection<MongoBlockedUser>("blocked_users").findOne({
      $or: [
        { blocker_id: context.user.id, blocked_id: otherUserId },
        { blocker_id: otherUserId, blocked_id: context.user.id },
      ],
    });
    if (block) {
      return context.client.finish(NextResponse.json({ error: "Messages cannot be sent between blocked users." }, { status: 403 }));
    }

    const cleanBody = sanitizePlainText(parsed.data.body, 2000);
    if (!cleanBody) {
      return context.client.finish(NextResponse.json({ error: "Message cannot be empty." }, { status: 400 }));
    }

    const now = new Date();
    const messageId = randomUUID();
    const message: MongoMessage = {
      _id: messageId,
      id: messageId,
      conversation_id: id,
      sender_id: context.user.id,
      sender_role: context.profile.role,
      body: cleanBody,
      attachment_name: parsed.data.attachmentName ? sanitizePlainText(parsed.data.attachmentName, 120) : null,
      read_by: [context.user.id],
      created_at: now,
    };

    const recipientUnreadField = isWorker ? "employer_unread_count" : "worker_unread_count";
    await Promise.all([
      context.db.collection<MongoMessage>("messages").insertOne(message),
      context.db.collection<MongoConversation>("conversations").updateOne(
        { _id: id },
        {
          $set: {
            last_message_preview: cleanBody.slice(0, 140),
            last_message_at: now,
            updated_at: now,
          },
          $inc: { [recipientUnreadField]: 1 },
        },
      ),
    ]);

    await createNotification(context.db, {
      userId: otherUserId,
      type: isWorker ? "WORKER_MESSAGE" : "EMPLOYER_MESSAGE",
      title: `New message: ${conversation.job_title_snapshot}`,
      body: cleanBody.slice(0, 120),
      actionUrl: `/messages?conversation=${id}`,
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ message: serializeMongo(message) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Message could not be sent." }, { status: 503 }));
  }
}
