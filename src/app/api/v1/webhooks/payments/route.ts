import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getMongoDatabase, isMongoConfigured } from "@/lib/mongodb/client";
import type { MongoPayment, MongoPaymentEvent } from "@/lib/mongodb/models";
import { verifyWebhookSignature } from "@/lib/payments/rules";

export async function POST(request: NextRequest) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Payment webhooks are disabled until provider approval." }, { status: 501 });
  }
  if (!isMongoConfigured()) {
    return NextResponse.json({ error: "MongoDB Atlas is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-shiftnear-signature");
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: { paymentId?: string; status?: "SETTLED" | "FAILED" | "REFUNDED"; reference?: string };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!payload.paymentId || !payload.status) {
    return NextResponse.json({ error: "paymentId and status are required." }, { status: 400 });
  }

  try {
    const db = await getMongoDatabase();
    const payment = await db.collection<MongoPayment>("payments").findOne({ _id: payload.paymentId });
    if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    if (payment.status === payload.status) return NextResponse.json({ ok: true, idempotent: true });

    const now = new Date();
    await db
      .collection<MongoPayment>("payments")
      .updateOne({ _id: payment.id }, { $set: { status: payload.status, reference_note: payload.reference ?? payment.reference_note, updated_at: now } });

    const eventId = randomUUID();
    await db.collection<MongoPaymentEvent>("payment_events").insertOne({
      _id: eventId,
      id: eventId,
      payment_id: payment.id,
      assignment_id: payment.assignment_id,
      actor_id: "webhook",
      actor_role: "system",
      event_type: `WEBHOOK_${payload.status}`,
      from_status: payment.status,
      to_status: payload.status,
      note: payload.reference ?? null,
      created_at: now,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 503 });
  }
}
