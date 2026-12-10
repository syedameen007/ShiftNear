import { NextRequest, NextResponse } from "next/server";
import { getJobApiContext, readJson } from "@/lib/jobs/api";
import { createNotification } from "@/lib/notifications/service";
import { createPaymentSchema } from "@/lib/payments/rules";
import type { Assignment, PaymentRecord } from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getJobApiContext(request);
  if ("response" in context) return context.response;

  try {
    let query = context.db
      .from("payments")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(100);

    if (context.profile.role === "worker") {
      query = query.eq("worker_id", context.user.id);
    } else if (context.profile.role === "employer") {
      query = query.eq("employer_id", context.user.id);
    }

    const { data: payRows, error } = await query;
    if (error) throw error;

    const payments = (payRows ?? []) as PaymentRecord[];
    const assignmentIds = [...new Set(payments.map((p) => p.assignment_id))];
    const { data: assignRows } = assignmentIds.length
      ? await context.db.from("assignments").select("*").in("id", assignmentIds)
      : { data: [] };

    const assignmentMap = new Map(((assignRows ?? []) as Assignment[]).map((a) => [a.id, a]));

    const items = payments.map((p) => {
      const a = assignmentMap.get(p.assignment_id);
      return {
        ...p,
        job_title: a?.job_title_snapshot ?? "Shift",
        business_name: a?.business_name_snapshot ?? "Business",
        worker_name: a?.worker_name_snapshot ?? "Worker",
      };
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
    return context.client.finish(
      NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment details." }, { status: 400 }),
    );
  }

  try {
    const { data: assignRow, error: assignErr } = await context.db
      .from("assignments")
      .select("*")
      .eq("id", parsed.data.assignmentId)
      .eq("employer_id", context.user.id)
      .maybeSingle();
    if (assignErr) throw assignErr;
    const assignment = assignRow as Assignment | null;
    if (!assignment) {
      return context.client.finish(NextResponse.json({ error: "Assignment not found." }, { status: 404 }));
    }
    if (assignment.status !== "COMPLETED" && assignment.status !== "CHECKED_IN") {
      return context.client.finish(
        NextResponse.json(
          { error: "Payments can only be recorded for checked-in or completed assignments." },
          { status: 409 },
        ),
      );
    }

    const nowIso = new Date().toISOString();
    const status = parsed.data.markPaid ? "PAID" : "PENDING";

    const { data: existing } = await context.db
      .from("payments")
      .select("id, status")
      .eq("assignment_id", assignment.id)
      .maybeSingle();

    const { data: payment, error: payErr } = await context.db
      .from("payments")
      .upsert(
        {
          assignment_id: assignment.id,
          job_id: assignment.job_id,
          worker_id: assignment.worker_id,
          employer_id: context.user.id,
          amount_due: parsed.data.amountDue,
          amount_paid: parsed.data.amountPaid,
          payment_method: parsed.data.paymentMethod,
          status,
          reference_note: parsed.data.referenceNote ?? null,
          paid_at: parsed.data.markPaid ? nowIso : null,
        },
        { onConflict: "assignment_id" },
      )
      .select("*")
      .single();
    if (payErr) throw payErr;

    const paymentId = (payment as PaymentRecord).id;
    await context.db.from("payment_events").insert({
      payment_id: paymentId,
      assignment_id: assignment.id,
      actor_id: context.user.id,
      actor_role: "employer",
      event_type: parsed.data.markPaid ? "DIRECT_PAYMENT_RECORDED" : "PAYMENT_PENDING_CREATED",
      from_status: (existing as { status?: string } | null)?.status ?? null,
      to_status: status,
      note: parsed.data.referenceNote ?? null,
    });

    await createNotification(context.db, {
      userId: assignment.worker_id,
      type: "PAYMENT_UPDATED",
      title: parsed.data.markPaid ? `Payment recorded: ₹${parsed.data.amountPaid}` : "Payment pending",
      body: `Employer recorded ${parsed.data.paymentMethod} payment for ${assignment.job_title_snapshot ?? "your shift"}. Confirm receipt when received.`,
      actionUrl: "/payments",
    }).catch(() => undefined);

    return context.client.finish(NextResponse.json({ payment }, { status: 201 }));
  } catch {
    return context.client.finish(NextResponse.json({ error: "Could not record payment." }, { status: 503 }));
  }
}
