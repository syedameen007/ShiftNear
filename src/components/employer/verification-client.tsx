"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import { Select, Textarea } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import type { Business, BusinessVerification } from "@/types/database";

export function EmployerVerificationClient() {
  const [business, setBusiness] = useState<Business | null>(null);
  const [submissions, setSubmissions] = useState<BusinessVerification[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingBiz, setSavingBiz] = useState(false);
  const [submittingVerif, setSubmittingVerif] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [bizForm, setBizForm] = useState({
    name: "",
    category: "",
    address: "",
    locality: "Whitefield",
    safeMeetingPoint: "",
    description: "",
  });

  const [verifForm, setVerifForm] = useState({
    registrationType: "GSTIN" as "GSTIN" | "UDYAM" | "SHOP_ESTABLISHMENT" | "FSSAI" | "INDIVIDUAL_ID" | "OTHER",
    registrationNumber: "",
    representativeName: "",
    documentReference: "",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const bizRes = await fetch("/api/v1/businesses");
      const bizData = (await bizRes.json()) as { businesses?: Business[]; error?: string };
      if (!bizRes.ok) throw new Error(bizData.error ?? "Could not load business.");
      const b = bizData.businesses?.[0] ?? null;
      setBusiness(b);
      if (b) {
        setBizForm({
          name: b.name,
          category: b.category,
          address: b.address,
          locality: b.locality,
          safeMeetingPoint: b.safe_meeting_point ?? "",
          description: b.description ?? "",
        });
        const vRes = await fetch(`/api/v1/businesses/${b.id}/verification`);
        if (vRes.ok) {
          const vData = (await vRes.json()) as { submissions?: BusinessVerification[] };
          setSubmissions(vData.submissions ?? []);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load verification.");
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

  async function saveBusiness(event: FormEvent) {
    event.preventDefault();
    if (!business) return;
    setSavingBiz(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(bizForm),
      });
      if (!res.ok) throw new Error("Could not update business details.");
      setNotice("Business profile updated.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update business details.");
    } finally {
      setSavingBiz(false);
    }
  }

  async function submitVerification(event: FormEvent) {
    event.preventDefault();
    if (!business) return;
    setSubmittingVerif(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/businesses/${business.id}/verification`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...verifForm,
          documentReference: verifForm.documentReference || null,
          notes: verifForm.notes || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not submit verification.");
      setNotice("Verification submitted. Only ShiftNear administrators can grant the Verified badge after review.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit verification.");
    } finally {
      setSubmittingVerif(false);
    }
  }

  if (loading) return <CardSkeleton className="mt-6" lines={6} />;

  const status = business?.verification_status ?? "UNVERIFIED";

  return (
    <div className="mt-6 space-y-6">
      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}
      {notice ? (
        <Card className="border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
      ) : null}

      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-3">
          {status === "VERIFIED" ? (
            <BadgeCheck className="size-8 text-emerald-700" />
          ) : (
            <ShieldAlert className="size-8 text-amber-600" />
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Verification status</p>
            <h2 className="text-xl font-bold text-slate-950">{status}</h2>
            {business?.verification_notes ? (
              <p className="mt-1 text-sm text-slate-600">Moderator note: {business.verification_notes}</p>
            ) : null}
          </div>
        </div>
        <Badge tone={status === "VERIFIED" ? "emerald" : status === "PENDING" ? "amber" : "neutral"}>
          {status === "VERIFIED" ? "Verified badge active" : "Admin review required"}
        </Badge>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-slate-950">Business profile &amp; meeting point</h2>
          <form onSubmit={saveBusiness} className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-slate-800">
              Business name
              <Input
                className="mt-1.5"
                value={bizForm.name}
                onChange={(e) => setBizForm((b) => ({ ...b, name: e.target.value }))}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Address
              <Input
                className="mt-1.5"
                value={bizForm.address}
                onChange={(e) => setBizForm((b) => ({ ...b, address: e.target.value }))}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Safe meeting location <span className="font-normal text-slate-400">(optional)</span>
              <Input
                className="mt-1.5"
                value={bizForm.safeMeetingPoint}
                onChange={(e) => setBizForm((b) => ({ ...b, safeMeetingPoint: e.target.value }))}
                placeholder="e.g. Main reception desk, Ground Floor"
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Business description
              <Textarea
                className="mt-1.5"
                value={bizForm.description}
                onChange={(e) => setBizForm((b) => ({ ...b, description: e.target.value }))}
              />
            </label>
            <Button type="submit" variant="outline" disabled={savingBiz}>
              {savingBiz ? "Saving…" : "Save business details"}
            </Button>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-slate-950">Submit business verification</h2>
          <p className="mt-1 text-xs text-slate-500">
            Provide your registration identifier and authorized representative name for admin review.
          </p>
          <form onSubmit={submitVerification} className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-slate-800">
              Registration / ID type
              <Select
                className="mt-1.5"
                value={verifForm.registrationType}
                onChange={(e) =>
                  setVerifForm((v) => ({
                    ...v,
                    registrationType: e.target.value as typeof verifForm.registrationType,
                  }))
                }
              >
                <option value="GSTIN">GSTIN</option>
                <option value="UDYAM">Udyam MSME</option>
                <option value="SHOP_ESTABLISHMENT">Shop &amp; Establishment</option>
                <option value="FSSAI">FSSAI License</option>
                <option value="INDIVIDUAL_ID">Individual Proprietor ID</option>
                <option value="OTHER">Other registration</option>
              </Select>
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Registration number
              <Input
                className="mt-1.5"
                required
                minLength={3}
                value={verifForm.registrationNumber}
                onChange={(e) => setVerifForm((v) => ({ ...v, registrationNumber: e.target.value }))}
                placeholder="e.g. 29ABCDE1234F1Z5"
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Authorized representative name
              <Input
                className="mt-1.5"
                required
                minLength={2}
                value={verifForm.representativeName}
                onChange={(e) => setVerifForm((v) => ({ ...v, representativeName: e.target.value }))}
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Document reference / URL <span className="font-normal text-slate-400">(optional)</span>
              <Input
                className="mt-1.5"
                value={verifForm.documentReference}
                onChange={(e) => setVerifForm((v) => ({ ...v, documentReference: e.target.value }))}
              />
            </label>
            <Button type="submit" disabled={submittingVerif || status === "SUSPENDED"}>
              {submittingVerif ? "Submitting…" : "Submit for verification"}
            </Button>
          </form>
        </Card>
      </div>

      {submissions.length > 0 ? (
        <Card className="p-6">
          <h3 className="text-base font-semibold text-slate-950">Verification history</h3>
          <div className="mt-4 space-y-3">
            {submissions.map((sub) => (
              <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">
                    {sub.registration_type} · {sub.registration_number}
                  </p>
                  <p className="text-xs text-slate-500">
                    Submitted {new Date(sub.submitted_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                  </p>
                </div>
                <Badge tone={sub.status === "VERIFIED" ? "emerald" : sub.status === "PENDING" ? "amber" : "rose"}>
                  {sub.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
