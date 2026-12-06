"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, MapPin, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { compensation } from "@/components/jobs/job-card";
import type { JobStatus, JobType, PaymentFrequency, PaymentUnit } from "@/types/database";

type Vacancy = {
  id: string;
  title: string;
  status: JobStatus;
  locality: string;
  job_type: JobType;
  workers_needed: number;
  applications_count?: number;
  workers_selected_count?: number;
  pay_amount: number | null;
  payment_unit: PaymentUnit;
  payment_frequency: PaymentFrequency;
  is_negotiable: boolean;
  published_at: string | null;
  vacancy_expires_at: string;
  created_at: string;
};

const labels: Record<JobStatus, string> = {
  DRAFT: "Draft", ACTIVE: "Active", PAUSED: "Paused", FILLED: "Filled",
  EXPIRED: "Expired", CANCELLED: "Cancelled", UNDER_REVIEW: "Under review",
};
const actions: Partial<Record<JobStatus, Array<[string, string]>>> = {
  DRAFT: [["publish", "Publish"], ["cancel", "Cancel"]],
  ACTIVE: [["pause", "Pause"], ["fill", "Mark filled"], ["cancel", "Cancel"]],
  PAUSED: [["reactivate", "Reactivate"], ["fill", "Mark filled"], ["cancel", "Cancel"]],
};

export function EmployerVacancies() {
  const [jobs, setJobs] = useState<Vacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ id: string; action: string } | null>(null);

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/v1/jobs/mine");
      const data = await response.json() as { jobs?: Vacancy[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Vacancies could not be loaded.");
      setJobs(data.jobs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vacancies could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/v1/jobs/mine").then(async (response) => {
      const data = await response.json() as { jobs?: Vacancy[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Vacancies could not be loaded.");
      if (active) setJobs(data.jobs ?? []);
    }).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : "Vacancies could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function changeStatus(jobId: string, action: string) {
    setPending(jobId);
    setError("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await response.json() as { status?: JobStatus; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Vacancy could not be updated.");
      setJobs((current) => current.map((job) => job.id === jobId ? { ...job, status: data.status ?? job.status } : job));
      setConfirming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vacancy could not be updated.");
    } finally {
      setPending("");
    }
  }

  const activeCount = jobs.filter((job) => job.status === "ACTIVE").length;
  const draftCount = jobs.filter((job) => job.status === "DRAFT").length;
  const closedCount = jobs.filter((job) => ["FILLED", "EXPIRED", "CANCELLED"].includes(job.status)).length;

  return <>
    <div className="mt-8 grid gap-3 sm:grid-cols-3">
      <Metric label="Active" value={activeCount} />
      <Metric label="Drafts" value={draftCount} />
      <Metric label="Closed" value={closedCount} />
    </div>
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Your vacancies</h2><p className="mt-1 text-sm text-slate-600">Create clear listings and keep each vacancy’s status up to date.</p></div>
      <Link href="/employer/jobs/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"><Plus className="size-4" />Create vacancy</Link>
    </div>
    {error && <Card role="alert" className="mt-5 border-rose-200 p-4 text-sm text-rose-800">{error}<button className="ml-2 font-semibold underline" onClick={() => { setLoading(true); void load(); }}>Try again</button></Card>}
    {loading ? <Card className="mt-5 p-8 text-sm text-slate-600">Loading your vacancies…</Card> : jobs.length === 0 ? (
      <Card className="mt-5 p-8"><h3 className="font-semibold">No vacancies posted yet</h3><p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">Add the role, pay, shift schedule and requirements. You can preview the saved draft in this dashboard before publishing.</p><Link href="/employer/jobs/new" className="mt-5 inline-flex h-11 items-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800">Create your first vacancy</Link></Card>
    ) : <div className="mt-5 space-y-4">{jobs.map((job) => {
      const statusStyle = job.status === "ACTIVE" ? "bg-emerald-50 text-emerald-900" : job.status === "DRAFT" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-900";
      const timestampLabel = job.status === "ACTIVE"
        ? `Closes ${new Date(job.vacancy_expires_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`
        : `Created ${new Date(job.created_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`;
      return <Card key={job.id} className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle}`}>{labels[job.status]}</span><span className="text-xs text-slate-500">{job.job_type.replaceAll("_", " ")}</span></div>
            <h3 className="mt-3 text-lg font-semibold">{job.title}</h3>
            <p className="mt-1 font-medium text-slate-800">{compensation(job.pay_amount, job.payment_unit, job.payment_frequency, job.is_negotiable)}</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600"><span className="inline-flex items-center gap-1"><MapPin className="size-4" />{job.locality}</span><span className="inline-flex items-center gap-1"><Users className="size-4" />{job.workers_selected_count ?? 0} of {job.workers_needed} selected</span><span className="inline-flex items-center gap-1"><CalendarClock className="size-4" />{timestampLabel}</span></div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!["EXPIRED", "CANCELLED", "FILLED"].includes(job.status) && <Link href={`/employer/jobs/${job.id}/edit`} className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-50">Edit</Link>}
            <Link href={`/jobs/${job.id}`} className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-50">View</Link>
            <Link href={`/employer/jobs/${job.id}/applicants`} className="inline-flex h-11 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100">Applicants ({job.applications_count ?? 0})</Link>
            {(actions[job.status] ?? []).map(([action, label]) => <Button key={action} variant={action === "cancel" || action === "fill" ? "outline" : "default"} disabled={pending === job.id} onClick={() => action === "cancel" || action === "fill" ? setConfirming({ id: job.id, action }) : void changeStatus(job.id, action)}>{pending === job.id ? "Saving…" : label}</Button>)}
          </div>
        </div>
        {confirming?.id === job.id && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><span>{confirming.action === "fill" ? "Mark this vacancy as filled? Workers will no longer see it in search." : "Cancel this vacancy? It will be removed from public search."}</span><div className="flex gap-2"><Button variant="outline" disabled={pending === job.id} onClick={() => setConfirming(null)}>Keep vacancy</Button><Button disabled={pending === job.id} onClick={() => void changeStatus(job.id, confirming.action)}>{pending === job.id ? "Saving…" : "Confirm"}</Button></div></div>}
      </Card>;
    })}</div>}
  </>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Card className="p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></Card>;
}
