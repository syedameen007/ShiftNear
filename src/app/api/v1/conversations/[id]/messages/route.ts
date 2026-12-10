import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";
import type { Conversation, Message } from "@/types/database";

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
    const { data: convRow, error: convErr } = await context.db
      .from("conversations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (convErr) throw convErr;
    const conversation = convRow as Conversation | null;
    if (!conversation) return context.client.finish(NextResponse.json({ error: "Conversation not found." }, { status: 404 }));

    const isParticipant =
      conversation.worker_id === context.user.id ||
      conversation.employer_id === context.user.id ||
      context.profile.role === "admin";
    if (!isParticipant) {
      return context.client.finish(NextResponse.json({ error: "You do not have access to this conversation." }, { status: 403 }));
    }

    const { data: msgRows, error: msgErr } = await context.db
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(200);
    if (msgErr) throw msgErr;

    const messages = (msgRows ?? []) as Message[];

    if (conversation.worker_id === context.user.id || conversation.employer_id === context.user.id) {
      const unreadField = conversation.worker_id === context.user.id ? "worker_unread_count" : "employer_unread_count";
      const unreadMsgs = messages.filter(
        (m) => m.sender_id !== context.user.id && !m.read_by.includes(context.user.id),
      );
      await Promise.all([
        ...unreadMsgs.map((m) =>
          context.db
            .from("messages")
            .update({ read_by: [...m.read_by, context.user.id] })
            .eq("id", m.id),
        ),
        context.db
          .from("conversations")
          .update({ [unreadField]: 0 })
          .eq("id", id),
      ]);
    }

    return context.client.finish(NextResponse.json({ conversation, messages }));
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
    return context.client.finish(
      NextResponse.json({ error: "Too many messages sent. Please wait a moment." }, { status: 429 }),
    );
  }

  const parsed = sendMessageSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 }),
    );
  }

  try {
    const { data: convRow, error: convErr } = await context.db
      .from("conversations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (convErr) throw convErr;
    const conversation = convRow as Conversation | null;
    if (!conversation) return context.client.finish(NextResponse.json({ error: "Conversation not found." }, { status: 404 }));

    const isWorker = conversation.worker_id === context.user.id;
    const isEmployer = conversation.employer_id === context.user.id;
    if (!isWorker && !isEmployer) {
      return context.client.finish(NextResponse.json({ error: "You cannot post in this conversation." }, { status: 403 }));
    }

    const otherUserId = isWorker ? conversation.employer_id : conversation.worker_id;
    const { data: block } = await context.db
      .from("blocked_users")
      .select("id")
      .or(
        `and(blocker_id.eq.${context.user.id},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${context.user.id})`,
      )
      .limit(1)
      .maybeSingle();
    if (block) {
      return context.client.finish(
        NextResponse.json({ error: "Messages cannot be sent between blocked users." }, { status: 403 }),
      );
    }

    const cleanBody = sanitizePlainText(parsed.data.body, 2000);
    if (!cleanBody) {
      return context.client.finish(NextResponse.json({ error: "Message cannot be empty." }, { status: 400 }));
    }

    const nowIso = new Date().toISOString();
    const recipientUnreadField = isWorker ? "employer_unread_count" : "worker_unread_count";
    const nextUnread = (isWorker ? conversation.employer_unread_count : conversation.worker_unread_count) + 1;

    const [{ data: message, error: msgErr }, { error: updErr }] = await Promise.all([
      context.db
        .from("messages")
        .insert({
          conversation_id: id,
          sender_id: context.user.id,
          sender_role: context.profile.role,
          body: cleanBody,
          attachment_name: parsed.data.attachmentName ? sanitizePlainText(parsed.data.attachmentName, 120) : null,
          read_by: [context.user.id],
        })
        .select("*")
        .single(),
      context.db
        .from("conversations")
        .update({
          last_message_preview: cleanBody.slice(0, 140),
          last_message_at: nowIso,
          [recipientUnreadField]: nextUnread,
        })
        .eq("id", id),
    ]);
    if (msgErr) throw msgErr;
    if (updErr) throw updErr;

    await createNotification(context.db, {
      userId: otherUserId,
      type: isWorker ? "WORKER_MESSAGE" : "EMPLOYER_MESSAGE",
      title: `New message: ${conversation.job_title_snapshot}`,
      body: cleanBody.slice(0, 120),
      actionUrl: `/messages?conversation=${id}`,
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ message }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Message could not be sent." }, { status: 503 }));
  }
}
