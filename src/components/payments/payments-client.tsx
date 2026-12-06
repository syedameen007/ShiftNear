"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, IndianRupee } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { PaymentRecord, PaymentStatus } from "@/types/database";

type EnrichedPayment = PaymentRecord & {
  job_title: string;
  business_name: string;
  worker_name: string;
};

const statusTone: Record<PaymentStatus, "neutral" | "amber" | "blue" | "emerald" | "rose"> = {
  NOT_STARTED: "neutral",
  PENDING: "amber",
  PAID: "blue",
  SETTLEMENT_PENDING: "amber",
  SETTLED: "emerald",
  FAILED: "rose",
  REFUNDED: "neutral",
  DISPUTED: "rose",
};

export function PaymentsClient({ role }: { role: "worker" | "employer" }) {
  const [payments, setPayments] = useState<EnrichedPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/payments");
      const data = (await res.json()) as { payments?: EnrichedPayment[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load payments.");
      setPayments(data.payments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load payments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function act(paymentId: string, payload: Record<string, unknown>, successText: string) {
    setBusyId(paymentId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/payments/${paymentId}/confirm`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update payment.");
      setNotice(successText);
      setDisputingId(null);
      setDisputeReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update payment.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <Card className="border-slate-200 bg-slate-50/70 p-4 text-xs leading-5 text-slate-600">
        ShiftNear supports direct employer-to-worker payments (Cash, UPI, Bank Transfer). ShiftNear does not
        hold worker funds or operate an internal wallet.
      </Card>

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}
      {notice ? (
        <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
      ) : null}

      {loading ? (
        <CardSkeleton />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={<IndianRupee className="size-6" />}
          title="No payment records yet"
          description="Payment records are created automatically once work assignments are completed."
        />
      ) : (
        payments.map((p) => (
          <Card key={p.id} className="p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone[p.status]}>{p.status.replaceAll("_", " ")}</Badge>
                  <Badge tone="neutral">{p.payment_method}</Badge>
                </div>
                <h2 className="mt-3 text-lg font-semibold text-slate-950">{p.job_title}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {role === "worker" ? p.business_name : `Worker: ${p.worker_name}`}
                </p>
                <p className="mt-2 text-base font-bold text-slate-950">
                  Due: ₹{p.amount_due.toLocaleString("en-IN")} · Paid: ₹{p.amount_paid.toLocaleString("en-IN")}
                </p>
                {p.reference_note ? (
                  <p className="mt-1 text-xs text-slate-500">Ref: {p.reference_note}</p>
                ) : null}
                {p.dispute_reason ? (
                  <p className="mt-2 text-xs font-medium text-rose-700">Dispute: {p.dispute_reason}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {role === "employer" && (p.status === "PENDING" || p.status === "NOT_STARTED") ? (
                  <Button
                    size="sm"
                    disabled={busyId === p.id}
                    onClick={() =>
                      void act(
                        p.id,
                        { action: "mark_paid", amountPaid: p.amount_due },
                        "Marked paid. Waiting for worker confirmation.",
                      )
                    }
                  >
                    Mark paid (₹{p.amount_due})
                  </Button>
                ) : null}

                {role === "worker" && (p.status === "PAID" || p.status === "PENDING") ? (
                  <Button
                    size="sm"
                    disabled={busyId === p.id}
                    onClick={() =>
                      void act(p.id, { action: "confirm_receipt" }, "Payment receipt confirmed and settled.")
                    }
                  >
                    <CheckCircle2 className="size-3.5" />
                    Confirm received
                  </Button>
                ) : null}

                {p.status !== "SETTLED" && p.status !== "DISPUTED" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDisputingId(disputingId === p.id ? null : p.id)}
                  >
                    <AlertTriangle className="size-3.5 text-rose-600" />
                    Dispute
                  </Button>
                ) : null}
              </div>
            </div>

            {disputingId === p.id ? (
              <div className="mt-4 flex flex-wrap gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                <Input
                  placeholder="Describe payment issue (min 5 characters)"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="flex-1"
                />
                <Button
                  size="sm"
                  variant="danger"
                  disabled={disputeReason.trim().length < 5 || busyId === p.id}
                  onClick={() =>
                    void act(p.id, { action: "dispute", disputeReason }, "Payment dispute logged for moderation.")
                  }
                >
                  Submit dispute
                </Button>
              </div>
            ) : null}
          </Card>
        ))
      )}
    </div>
  );
}
