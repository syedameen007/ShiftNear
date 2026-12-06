"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApplicationStatus, JobStatus, WorkerApplicationSnapshot } from "@/types/database";

type Applicant = { id: string; status: ApplicationStatus; worker_snapshot: WorkerApplicationSnapshot; applied_at: string };
type Vacancy = { id: string; title: string; status: JobStatus; workers_needed: number; applications_count: number; workers_selected_count: number; vacancy_expires_at: string };
type Action = "shortlist" | "select" | "reject";
const pageSize = 20;

const statusStyles: Record<ApplicationStatus, string> = {
  APPLIED: "bg-blue-50 text-blue-900", SHORTLISTED: "bg-violet-50 text-violet-900", SELECTED: "bg-emerald-50 text-emerald-900",
  REJECTED: "bg-slate-100 text-slate-700", WITHDRAWN: "bg-amber-50 text-amber-900",
};
const statusLabels: Record<ApplicationStatus, string> = {
  APPLIED: "Applied", SHORTLISTED: "Shortlisted", SELECTED: "Selected", REJECTED: "Declined", WITHDRAWN: "Withdrawn",
};

export function EmployerApplicants({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<Vacancy | null>(null);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ id: string; action: Action } | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (pageNumber = 1) => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/applications?page=${pageNumber}`);
      const data = await response.json() as { job?: Vacancy; applications?: Applicant[]; page?: number; total?: number; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Applicants could not be loaded.");
      setJob(data.job ?? null);
      setApplicants(data.applications ?? []);
      setPage(data.page ?? pageNumber);
      setTotal(data.total ?? 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Applicants could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function updateApplication(applicationId: string, action: Action) {
    setPending(applicationId); setError("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/applications/${applicationId}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "This application could not be updated.");
      setConfirming(null);
      await load(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This application could not be updated.");
    } finally {
      setPending("");
    }
  }

  const selected = job?.workers_selected_count ?? 0;
  const remaining = job ? Math.max(0, job.workers_needed - selected) : 0;

  return <>
    <Link href="/employer/jobs" className="mt-7 inline-flex items-center gap-1 text-sm font-medium text-emerald-800"><ArrowLeft className="size-4" />Your vacancies</Link>
    <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">Applicants</h1>
    {job && <><p className="mt-2 text-base text-slate-700">{job.title}</p><div className="mt-5 grid gap-3 sm:grid-cols-3"><Metric label="Applications" value={job.applications_count} /><Metric label="Workers selected" value={selected} /><Metric label="Positions open" value={remaining} /></div></>}
    {error && <Card role="alert" className="mt-6 border-rose-200 p-4 text-sm text-rose-800">{error}<button className="ml-2 font-semibold underline" onClick={() => void load(page)}>Try again</button></Card>}
    {loading ? <Card className="mt-6 p-8 text-sm text-slate-600">Loading applicants…</Card> : applicants.length === 0 ? <Card className="mt-6 p-8"><h2 className="font-semibold">No applications yet</h2><p className="mt-2 text-sm leading-6 text-slate-600">New worker applications for this vacancy will appear here.</p></Card> : <><div className="mt-6 space-y-4">{applicants.map((applicant) => {
      const canShortlist = applicant.status === "APPLIED";
      const canSelect = (applicant.status === "APPLIED" || applicant.status === "SHORTLISTED") && remaining > 0 && job?.status === "ACTIVE";
      const canReject = applicant.status === "APPLIED" || applicant.status === "SHORTLISTED";
      return <Card key={applicant.id} className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[applicant.status]}`}>{statusLabels[applicant.status]}</span><span className="text-xs text-slate-500">Applied {new Date(applicant.applied_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</span></div>
          <h2 className="mt-3 flex items-center gap-2 text-lg font-semibold"><UserRound aria-hidden="true" className="size-5 text-slate-500" />{applicant.worker_snapshot.full_name}</h2>
          {applicant.worker_snapshot.bio && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-slate-600">{applicant.worker_snapshot.bio}</p>}
          {applicant.worker_snapshot.skills.length > 0 && <p className="mt-3 text-sm"><span className="font-medium">Skills:</span> <span className="text-slate-600">{applicant.worker_snapshot.skills.join(", ")}</span></p>}
          {applicant.worker_snapshot.preferred_localities.length > 0 && <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600"><MapPin className="size-4" />{applicant.worker_snapshot.preferred_localities.join(", ")}</p>}
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">{canShortlist && <Button variant="outline" disabled={pending === applicant.id} onClick={() => void updateApplication(applicant.id, "shortlist")}>Shortlist</Button>}{canSelect && <Button disabled={pending === applicant.id} onClick={() => setConfirming({ id: applicant.id, action: "select" })}>Select worker</Button>}{canReject && <Button variant="ghost" disabled={pending === applicant.id} onClick={() => setConfirming({ id: applicant.id, action: "reject" })}>Decline</Button>}</div></div>
        {confirming?.id === applicant.id && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><span>{confirming.action === "select" ? `Select ${applicant.worker_snapshot.full_name}? This assigns one of the ${job?.workers_needed ?? 0} available positions.` : `Decline ${applicant.worker_snapshot.full_name} for this vacancy?`}</span><div className="flex gap-2"><Button variant="outline" disabled={pending === applicant.id} onClick={() => setConfirming(null)}>Cancel</Button><Button disabled={pending === applicant.id} onClick={() => void updateApplication(applicant.id, confirming.action)}>{pending === applicant.id ? "Saving…" : confirming.action === "select" ? "Confirm selection" : "Confirm decline"}</Button></div></div>}
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">Worker phone number and date of birth are not included in this application profile.</p>
      </Card>;
    })}</div>{total > pageSize && <div className="mt-5 flex items-center justify-between"><p className="text-sm text-slate-500">Page {page} of {Math.ceil(total / pageSize)}</p><div className="flex gap-2"><Button variant="outline" disabled={loading || page <= 1} onClick={() => void load(page - 1)}>Previous</Button><Button variant="outline" disabled={loading || page >= Math.ceil(total / pageSize)} onClick={() => void load(page + 1)}>Next</Button></div></div>}</>}
  </>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Card className="p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 inline-flex items-center gap-2 text-2xl font-semibold"><Users className="size-4 text-emerald-800" />{value}</p></Card>;
}
