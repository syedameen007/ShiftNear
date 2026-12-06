import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoPayment, MongoPaymentEvent } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";
import { confirmPaymentSchema, nextPaymentStatus } from "@/lib/payments/rules";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  const parsed = confirmPaymentSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment action." }, { status: 400 }));
  }

  try {
    const payment = await context.db.collection<MongoPayment>("payments").findOne({ _id: id });
    if (!payment) return context.client.finish(NextResponse.json({ error: "Payment record not found." }, { status: 404 }));

    const isWorker = payment.worker_id === context.user.id;
    const isEmployer = payment.employer_id === context.user.id;
    const isAdmin = context.profile.role === "admin";
    if (!isWorker && !isEmployer && !isAdmin) {
      return context.client.finish(NextResponse.json({ error: "Access denied." }, { status: 403 }));
    }

    const nextStatus = nextPaymentStatus(payment.status, parsed.data.action, context.profile.role);
    if (!nextStatus) {
      return context.client.finish(
        NextResponse.json({ error: `Cannot perform ${parsed.data.action} when payment is ${payment.status}.` }, { status: 409 }),
      );
    }

    const now = new Date();
    const update: Record<string, unknown> = { status: nextStatus, updated_at: now };
    if (parsed.data.action === "mark_paid") {
      update.paid_at = now;
      if (parsed.data.amountPaid !== undefined) update.amount_paid = parsed.data.amountPaid;
      if (parsed.data.referenceNote !== undefined) update.reference_note = parsed.data.referenceNote;
    }
    if (parsed.data.action === "confirm_receipt") {
      update.worker_confirmed_at = now;
    }
    if (parsed.data.action === "dispute") {
      update.dispute_reason = parsed.data.disputeReason ?? "Payment amount or status disputed.";
    }

    const updated = await context.db
      .collection<MongoPayment>("payments")
      .findOneAndUpdate({ _id: id, status: payment.status }, { $set: update }, { returnDocument: "after" });
    if (!updated) return context.client.finish(NextResponse.json({ error: "Payment status changed. Refresh and try again." }, { status: 409 }));

    const eventId = randomUUID();
    await context.db.collection<MongoPaymentEvent>("payment_events").insertOne({
      _id: eventId,
      id: eventId,
      payment_id: id,
      assignment_id: payment.assignment_id,
      actor_id: context.user.id,
      actor_role: context.profile.role,
      event_type: `PAYMENT_${nextStatus}`,
      from_status: payment.status,
      to_status: nextStatus,
      note: parsed.data.disputeReason ?? parsed.data.referenceNote ?? null,
      created_at: now,
    });

    const recipient = isWorker ? payment.employer_id : payment.worker_id;
    await createNotification(context.db, {
      userId: recipient,
      type: "PAYMENT_UPDATED",
      title: `Payment ${nextStatus.toLowerCase()}`,
      body:
        nextStatus === "SETTLED"
          ? "Worker confirmed receipt of the direct payment."
          : nextStatus === "DISPUTED"
            ? "A payment record has been marked disputed for review."
            : "Payment record updated.",
      actionUrl: isWorker ? "/employer/payments" : "/payments",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ payment: serializeMongo(updated) }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not update payment." }, { status: 503 }));
  }
}
