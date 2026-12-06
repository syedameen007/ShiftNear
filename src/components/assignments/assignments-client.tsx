"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, IndianRupee, MapPin, Star, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Select, Textarea } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { Assignment, AssignmentStatus, PaymentMethod, PaymentRecord } from "@/types/database";

type EnrichedAssignment = Assignment & {
  payment: PaymentRecord | null;
  has_reviewed: boolean;
};

const statusTone: Record<AssignmentStatus, "blue" | "emerald" | "amber" | "rose" | "neutral" | "violet"> = {
  SELECTED: "blue",
  OFFERED: "blue",
  CONFIRMED: "violet",
  CHECKED_IN: "amber",
  COMPLETED: "emerald",
  CANCELLED: "neutral",
  NO_SHOW: "rose",
  DISPUTED: "rose",
  WITHDRAWN: "amber",
};

export function AssignmentsClient({ role }: { role: "worker" | "employer" }) {
  const [items, setItems] = useState<EnrichedAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rating, setRating] = useState({ punctuality: 5, communication: 5, conduct: 5, completion: 5, comment: "" });
  const [payingId, setPayingId] = useState<string | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amountDue: "",
    amountPaid: "",
    paymentMethod: "UPI" as PaymentMethod,
    referenceNote: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/assignments");
      const data = (await res.json()) as { assignments?: EnrichedAssignment[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not load assignments.");
      setItems(data.assignments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load assignments.");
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

  async function runAction(url: string, body: Record<string, unknown>, id: string, successText: string) {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(url, {
        method: url.includes("/attendance") || url.includes("/complete") || url.includes("/payments") || url.includes("/reviews") ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update shift.");
      setNotice(successText);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update shift.");
    } finally {
      setBusyId("");
    }
  }

  async function submitReview(assignmentId: string) {
    await runAction(
      "/api/v1/reviews",
      {
        assignmentId,
        punctuality: rating.punctuality,
        communication: rating.communication,
        conduct: rating.conduct,
        completion: rating.completion,
        comment: rating.comment.trim() || null,
      },
      assignmentId,
      "Verified review submitted.",
    );
    setReviewingId(null);
  }

  async function recordPayment(assignmentId: string) {
    await runAction(
      "/api/v1/payments",
      {
        assignmentId,
        amountDue: Number(paymentForm.amountDue),
        amountPaid: Number(paymentForm.amountPaid),
        paymentMethod: paymentForm.paymentMethod,
        referenceNote: paymentForm.referenceNote.trim() || null,
        markPaid: true,
      },
      assignmentId,
      "Direct payment recorded. The worker can now confirm receipt.",
    );
    setPayingId(null);
  }

  return (
    <div className="mt-6 space-y-4">
      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}
      {notice ? (
        <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Clock3 className="size-6" />}
          title="No shift assignments yet"
          description={
            role === "worker"
              ? "When an employer selects your application, your shift assignment and attendance tools appear here."
              : "Select applicants on your vacancies to create shift assignments and track attendance."
          }
        />
      ) : (
        items.map((item) => (
          <Card key={item.id} className="p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone[item.status]}>{item.status.replaceAll("_", " ")}</Badge>
                  {item.payment ? (
                    <Badge tone={item.payment.status === "SETTLED" ? "emerald" : "amber"}>
                      <IndianRupee className="size-3" />
                      Payment: {item.payment.status}
                    </Badge>
                  ) : null}
                </div>
                <h2 className="mt-3 text-lg font-semibold text-slate-950">{item.job_title_snapshot}</h2>
                <p className="mt-1 text-sm font-medium text-slate-600">
                  {role === "worker" ? item.business_name_snapshot : `Worker: ${item.worker_name_snapshot ?? "Selected worker"}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                  {item.locality_snapshot ? (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" />
                      {item.locality_snapshot}
                    </span>
                  ) : null}
                  {item.agreed_pay_amount ? (
                    <span>Agreed pay: ₹{item.agreed_pay_amount.toLocaleString("en-IN")}</span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {role === "worker" && (item.status === "SELECTED" || item.status === "OFFERED") ? (
                  <Button
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void runAction(
                        `/api/v1/assignments/${item.id}`,
                        { action: "confirm" },
                        item.id,
                        "Shift availability confirmed.",
                      )
                    }
                  >
                    <CheckCircle2 className="size-3.5" />
                    Confirm shift
                  </Button>
                ) : null}

                {(item.status === "CONFIRMED" || item.status === "SELECTED") ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void runAction(
                        `/api/v1/assignments/${item.id}/attendance`,
                        { action: "check_in" },
                        item.id,
                        "Attendance check-in recorded.",
                      )
                    }
                  >
                    Record check-in
                  </Button>
                ) : null}

                {role === "employer" && (item.status === "CHECKED_IN" || item.status === "CONFIRMED" || item.status === "SELECTED") ? (
                  <Button
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void runAction(
                        `/api/v1/assignments/${item.id}/complete`,
                        {},
                        item.id,
                        "Work marked completed.",
                      )
                    }
                  >
                    Mark completed
                  </Button>
                ) : null}

                {role === "employer" && (item.status === "CONFIRMED" || item.status === "SELECTED") ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void runAction(
                        `/api/v1/assignments/${item.id}/attendance`,
                        { action: "no_show" },
                        item.id,
                        "Marked as no-show.",
                      )
                    }
                  >
                    <XCircle className="size-3.5 text-rose-600" />
                    No-show
                  </Button>
                ) : null}

                {role === "employer" && item.status === "COMPLETED" && item.payment?.status !== "PAID" && item.payment?.status !== "SETTLED" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPayingId(payingId === item.id ? null : item.id);
                      const amt = String(item.agreed_pay_amount ?? 500);
                      setPaymentForm({ amountDue: amt, amountPaid: amt, paymentMethod: "UPI", referenceNote: "" });
                    }}
                  >
                    <IndianRupee className="size-3.5" />
                    Record payment
                  </Button>
                ) : null}

                {item.status === "COMPLETED" && !item.has_reviewed ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setReviewingId(reviewingId === item.id ? null : item.id)}
                  >
                    <Star className="size-3.5 text-amber-500" />
                    Leave review
                  </Button>
                ) : null}
              </div>
            </div>

            {payingId === item.id ? (
              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">Record direct employer-to-worker payment</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    type="number"
                    placeholder="Amount due (₹)"
                    value={paymentForm.amountDue}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, amountDue: e.target.value }))}
                  />
                  <Input
                    type="number"
                    placeholder="Amount paid (₹)"
                    value={paymentForm.amountPaid}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, amountPaid: e.target.value }))}
                  />
                  <Select
                    value={paymentForm.paymentMethod}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, paymentMethod: e.target.value as PaymentMethod }))}
                  >
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="OTHER">Other direct method</option>
                  </Select>
                </div>
                <Input
                  placeholder="Optional reference (e.g. UPI Ref / receipt note)"
                  value={paymentForm.referenceNote}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, referenceNote: e.target.value }))}
                />
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setPayingId(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={() => void recordPayment(item.id)}>
                    Save payment record
                  </Button>
                </div>
              </div>
            ) : null}

            {reviewingId === item.id ? (
              <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-sm font-semibold text-slate-900">Verified post-assignment review (1–5)</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(["punctuality", "communication", "conduct", "completion"] as const).map((field) => (
                    <label key={field} className="text-xs font-medium capitalize text-slate-700">
                      {field}
                      <Select
                        className="mt-1 h-9 text-xs"
                        value={rating[field]}
                        onChange={(e) => setRating((r) => ({ ...r, [field]: Number(e.target.value) }))}
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} / 5
                          </option>
                        ))}
                      </Select>
                    </label>
                  ))}
                </div>
                <Textarea
                  placeholder="Share factual feedback about this assignment"
                  value={rating.comment}
                  onChange={(e) => setRating((r) => ({ ...r, comment: e.target.value }))}
                  className="min-h-16"
                />
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setReviewingId(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={() => void submitReview(item.id)}>
                    Submit review
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>
        ))
      )}
    </div>
  );
}
