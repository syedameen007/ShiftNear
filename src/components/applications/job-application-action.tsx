"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApplicationStatus } from "@/types/database";

type ApplicationPreview = { id: string; status: ApplicationStatus; can_withdraw?: boolean };
type LoadState = "loading" | "ready" | "signed-out" | "wrong-role" | "profile-incomplete" | "auth-unavailable" | "unavailable";

const statusLabels: Record<ApplicationStatus, string> = {
  APPLIED: "Application sent",
  VIEWED: "Viewed by employer",
  SHORTLISTED: "Shortlisted",
  SELECTED: "Selected",
  REJECTED: "Not selected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};

export function JobApplicationAction({ jobId, active }: { jobId: string; active: boolean }) {
  const [application, setApplication] = useState<ApplicationPreview | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/v1/applications?jobId=${encodeURIComponent(jobId)}`);
      const data = await response.json() as { application?: ApplicationPreview | null; error?: string };
      if (response.status === 401) { setLoadState("signed-out"); return; }
      if (response.status === 403) { setLoadState("wrong-role"); return; }
      if (response.status === 409) { setLoadState("profile-incomplete"); return; }
      if (response.status === 503 && data.error?.toLowerCase().includes("phone sign-in")) { setLoadState("auth-unavailable"); return; }
      if (!response.ok) { setMessage(data.error ?? "Application status is unavailable."); setLoadState("unavailable"); return; }
      setApplication(data.application ?? null);
      setLoadState("ready");
    } catch {
      setMessage("Application status is unavailable. Check your connection and try again.");
      setLoadState("unavailable");
    }
  }, [jobId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function apply() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = await response.json() as { application?: ApplicationPreview; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Your application could not be sent.");
      setApplication(data.application ?? null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your application could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (!active) return <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This vacancy is no longer accepting applications.</p>;
  if (loadState === "loading") return <p className="mt-5 text-sm text-slate-600">Checking your application status…</p>;
  if (application) return <div className="mt-5 rounded-xl bg-emerald-50 p-4"><p className="font-semibold text-emerald-950">{statusLabels[application.status]}</p><p className="mt-1 text-sm leading-5 text-emerald-900">You can review this application from your <Link className="font-semibold underline underline-offset-2" href="/applications">applications page</Link>.</p>{application.status === "WITHDRAWN" && <p className="mt-2 text-xs leading-5 text-emerald-900">This vacancy allows one application per worker, so you can’t reapply after withdrawing.</p>}</div>;
  if (loadState === "signed-out") return <div className="mt-5"><Link href="/login" className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800">Sign in to apply</Link></div>;
  if (loadState === "wrong-role") return <p className="mt-5 rounded-lg bg-slate-50 p-3 text-sm leading-5 text-slate-700">Applications are available from worker accounts.</p>;
  if (loadState === "profile-incomplete") return <div className="mt-5"><p className="text-sm leading-5 text-slate-700">Complete your worker profile before applying.</p><Link href="/onboarding" className="mt-3 inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50">Complete profile</Link></div>;
  if (loadState === "auth-unavailable") return <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm leading-5 text-amber-900">Phone sign-in is not configured yet. Applications will open after the ShiftNear account team enables phone authentication.</p>;

  return <div className="mt-5">
    {message && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm leading-5 text-rose-800">{message}</p>}
    {loadState === "unavailable" && <Button variant="outline" className="w-full" onClick={() => { setLoadState("loading"); setMessage(""); void load(); }}>Check again</Button>}
    {loadState === "ready" && <Button className="w-full" disabled={busy} onClick={() => void apply()}>{busy ? "Sending application…" : "Apply for this job"}</Button>}
  </div>;
}

export function ApplicationStatusLegend() {
  return <Card className="mt-6 p-5"><h2 className="font-semibold">Application status</h2><p className="mt-2 text-sm leading-6 text-slate-600">Employers review each application privately. You’ll see when they shortlist, select or decline your application.</p></Card>;
}
