import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { serializeMongo } from "@/lib/mongodb/client";
import type { MongoAssignment, MongoPayment, MongoPaymentEvent } from "@/lib/mongodb/models";
import { createNotification } from "@/lib/notifications/service";
import { createPaymentSchema } from "@/lib/payments/rules";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    const filter =
      context.profile.role === "worker"
        ? { worker_id: context.user.id }
        : context.profile.role === "employer"
          ? { employer_id: context.user.id }
          : {};

    const payments = await context.db
      .collection<MongoPayment>("payments")
      .find(filter)
      .sort({ updated_at: -1 })
      .limit(100)
      .toArray();

    const assignmentIds = [...new Set(payments.map((p) => p.assignment_id))];
    const assignments = assignmentIds.length
      ? await context.db.collection<MongoAssignment>("assignments").find({ _id: { $in: assignmentIds } }).toArray()
      : [];
    const assignmentMap = new Map(assignments.map((a) => [a.id, a]));

    const items = payments.map((p) => {
      const a = assignmentMap.get(p.assignment_id);
      return serializeMongo({
        ...p,
        job_title: a?.job_title_snapshot ?? "Shift",
        business_name: a?.business_name_snapshot ?? "Business",
        worker_name: a?.worker_name_snapshot ?? "Worker",
      });
    });

    return context.client.finish(NextResponse.json({ payments: items }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not load payment records." }, { status: 503 }));
  }
}

export async function POST(request: NextRequest) {
  const context = await getJobApiContext(request, "employer");
  if ("response" in context) return context.response;
  const parsed = createPaymentSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return context.client.finish(NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment details." }, { status: 400 }));
  }

  try {
    const assignment = await context.db
      .collection<MongoAssignment>("assignments")
      .findOne({ _id: parsed.data.assignmentId, employer_id: context.user.id });
    if (!assignment) {
      return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));
    }
    if (assignment.status !== "COMPLETED" && assignment.status !== "CHECKED_IN") {
      return context.client.finish(
        NextResponse.json({ error: "Payments can only be recorded for checked-in or completed assignments." }, { status: 409 }),
      );
    }

    const now = new Date();
    const status = parsed.data.markPaid ? "PAID" : "PENDING";
    const newId = randomUUID();
    const existing = await context.db.collection<MongoPayment>("payments").findOne({ assignment_id: assignment.id });
    const paymentId = existing?.id ?? newId;

    const payment = await context.db.collection<MongoPayment>("payments").findOneAndUpdate(
      { assignment_id: assignment.id },
      {
        $setOnInsert: {
          _id: paymentId,
          id: paymentId,
          assignment_id: assignment.id,
          job_id: assignment.job_id,
          worker_id: assignment.worker_id,
          employer_id: context.user.id,
          worker_confirmed_at: null,
          dispute_reason: null,
          created_at: now,
        },
        $set: {
          amount_due: parsed.data.amountDue,
          amount_paid: parsed.data.amountPaid,
          payment_method: parsed.data.paymentMethod,
          status,
          reference_note: parsed.data.referenceNote ?? null,
          paid_at: parsed.data.markPaid ? now : null,
          updated_at: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    const eventId = randomUUID();
    await context.db.collection<MongoPaymentEvent>("payment_events").insertOne({
      _id: eventId,
      id: eventId,
      payment_id: paymentId,
      assignment_id: assignment.id,
      actor_id: context.user.id,
      actor_role: "employer",
      event_type: parsed.data.markPaid ? "DIRECT_PAYMENT_RECORDED" : "PAYMENT_PENDING_CREATED",
      from_status: existing?.status ?? null,
      to_status: status,
      note: parsed.data.referenceNote ?? null,
      created_at: now,
    });

    await createNotification(context.db, {
      userId: assignment.worker_id,
      type: "PAYMENT_UPDATED",
      title: parsed.data.markPaid ? `Payment recorded: ₹${parsed.data.amountPaid}` : "Payment pending",
      body: `Employer recorded ${parsed.data.paymentMethod} payment for ${assignment.job_title_snapshot ?? "your shift"}. Confirm receipt when received.`,
      actionUrl: "/payments",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ payment: serializeMongo(payment) }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not record payment." }, { status: 503 }));
  }
}
