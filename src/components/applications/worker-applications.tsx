"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { compensation } from "@/components/jobs/job-card";
import type { ApplicationStatus, JobStatus, JobType, PaymentFrequency, PaymentUnit, WorkerApplicationSnapshot } from "@/types/database";

type ApplicationItem = {
  id: string;
  status: ApplicationStatus;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: string;
  can_withdraw: boolean;
  job: null | {
    id: string; title: string; business_name: string; status: JobStatus; locality: string; city: string; job_type: JobType;
    pay_amount: number | null; payment_unit: PaymentUnit; payment_frequency: PaymentFrequency; is_negotiable: boolean;
    workers_needed: number; workers_selected_count: number; vacancy_expires_at: string;
  };
};
const pageSize = 20;

const statusStyles: Record<ApplicationStatus, string> = {
  APPLIED: "bg-blue-50 text-blue-900",
  VIEWED: "bg-sky-50 text-sky-900",
  SHORTLISTED: "bg-violet-50 text-violet-900",
  SELECTED: "bg-emerald-50 text-emerald-900",
  REJECTED: "bg-slate-100 text-slate-700",
  WITHDRAWN: "bg-amber-50 text-amber-900",
  CANCELLED: "bg-rose-50 text-rose-900",
};
const statusLabels: Record<ApplicationStatus, string> = {
  APPLIED: "Application sent",
  VIEWED: "Viewed",
  SHORTLISTED: "Shortlisted",
  SELECTED: "Selected",
  REJECTED: "Not selected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};

export function WorkerApplications() {
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (pageNumber = 1) => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/v1/applications?page=${pageNumber}`);
      const data = await response.json() as { applications?: ApplicationItem[]; total?: number; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Your applications could not be loaded.");
      setItems(data.applications ?? []);
      setTotal(data.total ?? 0);
      setPage(pageNumber);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your applications could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function withdraw(applicationId: string) {
    setPending(applicationId); setError("");
    try {
      const response = await fetch(`/api/v1/applications/${applicationId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "withdraw" }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "This application could not be withdrawn.");
      setConfirming("");
      await load(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This application could not be withdrawn.");
    } finally {
      setPending("");
    }
  }

  return <>
    {error && <Card role="alert" className="mt-6 border-rose-200 p-4 text-sm text-rose-800">{error}<button className="ml-2 font-semibold underline" onClick={() => void load()}>Try again</button></Card>}
    {loading ? <Card className="mt-6 p-8 text-sm text-slate-600">Loading your applications…</Card> : items.length === 0 ? (
      <Card className="mt-6 p-8"><h2 className="text-lg font-semibold">No applications yet</h2><p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">When you find a role that fits, apply in one tap. Employers can see your profile snapshot without your phone number or date of birth.</p><Link className="mt-5 inline-flex h-11 items-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800" href="/jobs">Find local work</Link></Card>
    ) : <><div className="mt-6 space-y-4">{items.map((item) => item.job ? <Card key={item.id} className="p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[item.status]}`}>{statusLabels[item.status]}</span>
        <h2 className="mt-3 text-lg font-semibold"><Link href={`/jobs/${item.job.id}`} className="hover:text-emerald-800">{item.job.title}</Link></h2>
        <p className="mt-1 text-sm text-slate-600">{item.job.business_name}</p>
        <p className="mt-2 font-medium text-slate-900">{compensation(item.job.pay_amount, item.job.payment_unit, item.job.payment_frequency, item.job.is_negotiable)}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600"><span className="inline-flex items-center gap-1"><MapPin className="size-4" />{item.job.locality}, {item.job.city}</span><span className="inline-flex items-center gap-1"><Users className="size-4" />{Math.max(0, item.job.workers_needed - item.job.workers_selected_count)} positions open</span><span className="inline-flex items-center gap-1"><CalendarClock className="size-4" />Applied {new Date(item.applied_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</span></div>
        {item.job.status === "FILLED" && <p className="mt-3 text-xs text-slate-500">This vacancy has reached its worker capacity.</p>}
      </div>
      {item.can_withdraw && <div className="sm:pt-1"><Button variant="outline" disabled={pending === item.id} onClick={() => setConfirming(confirming === item.id ? "" : item.id)}>Withdraw</Button></div>}
      </div>
      {confirming === item.id && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><span>Withdraw this application? You won’t be able to apply to this vacancy again.</span><div className="flex gap-2"><Button variant="outline" disabled={pending === item.id} onClick={() => setConfirming("")}>Keep application</Button><Button disabled={pending === item.id} onClick={() => void withdraw(item.id)}>{pending === item.id ? "Withdrawing…" : "Confirm withdrawal"}</Button></div></div>}
    </Card> : <Card key={item.id} className="p-5"><p className="font-semibold">{statusLabels[item.status]}</p><p className="mt-1 text-sm text-slate-600">The vacancy details are no longer available.</p></Card>)}</div>{total > pageSize && <div className="mt-5 flex items-center justify-between"><p className="text-sm text-slate-500">Page {page} of {Math.ceil(total / pageSize)}</p><div className="flex gap-2"><Button variant="outline" disabled={loading || page <= 1} onClick={() => void load(page - 1)}>Previous</Button><Button variant="outline" disabled={loading || page >= Math.ceil(total / pageSize)} onClick={() => void load(page + 1)}>Next</Button></div></div>}</>}
  </>;
}
