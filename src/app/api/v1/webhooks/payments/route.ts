import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { verifyWebhookSignature } from "@/lib/payments/rules";
import type { PaymentRecord } from "@/types/database";

export async function POST(request: NextRequest) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Payment webhooks are disabled until provider approval." }, { status: 501 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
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
    const db = createAdminClient();
    const { data: payRow, error } = await db
      .from("payments")
      .select("*")
      .eq("id", payload.paymentId)
      .maybeSingle();
    if (error) throw error;
    const payment = payRow as PaymentRecord | null;
    if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    if (payment.status === payload.status) return NextResponse.json({ ok: true, idempotent: true });

    await db
      .from("payments")
      .update({
        status: payload.status,
        reference_note: payload.reference ?? payment.reference_note,
      })
      .eq("id", payment.id);

    await db.from("payment_events").insert({
      payment_id: payment.id,
      assignment_id: payment.assignment_id,
      actor_id: "webhook",
      actor_role: "system",
      event_type: `WEBHOOK_${payload.status}`,
      from_status: payment.status,
      to_status: payload.status,
      note: payload.reference ?? null,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 503 });
  }
}
