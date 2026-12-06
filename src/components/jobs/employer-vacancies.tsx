"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, MapPin, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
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
  last_confirmed_at: string | null;
  reminder_stage?: number;
  vacancy_expires_at: string;
  created_at: string;
};

const labels: Record<JobStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  PAUSED: "Paused",
  FILLED: "Filled",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  UNDER_REVIEW: "Under review",
};

const actions: Partial<Record<JobStatus, Array<[string, string]>>> = {
  DRAFT: [
    ["publish", "Publish"],
    ["cancel", "Cancel"],
  ],
  ACTIVE: [
    ["pause", "Pause"],
    ["fill", "Mark filled"],
    ["cancel", "Cancel"],
  ],
  PAUSED: [
    ["reactivate", "Reactivate"],
    ["fill", "Mark filled"],
    ["cancel", "Cancel"],
  ],
};

export function EmployerVacancies() {
  const [jobs, setJobs] = useState<Vacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ id: string; action: string } | null>(null);

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/v1/jobs/mine");
      const data = (await response.json()) as { jobs?: Vacancy[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Vacancies could not be loaded.");
      setJobs(data.jobs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vacancies could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  async function changeStatus(jobId: string, action: string) {
    setPending(jobId);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json()) as { status?: JobStatus; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Vacancy could not be updated.");
      setJobs((current) => current.map((job) => (job.id === jobId ? { ...job, status: data.status ?? job.status } : job)));
      setConfirming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vacancy could not be updated.");
    } finally {
      setPending("");
    }
  }

  async function confirmActive(jobId: string) {
    setPending(jobId);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/confirm`, { method: "POST" });
      const data = (await response.json()) as { confirmedAt?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not confirm vacancy.");
      setJobs((current) =>
        current.map((job) =>
          job.id === jobId
            ? { ...job, last_confirmed_at: data.confirmedAt ?? new Date().toISOString(), reminder_stage: 0 }
            : job,
        ),
      );
      setNotice("Vacancy availability confirmed. The 3-day reminder cycle has been reset.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm vacancy.");
    } finally {
      setPending("");
    }
  }

  const activeCount = jobs.filter((job) => job.status === "ACTIVE").length;
  const draftCount = jobs.filter((job) => job.status === "DRAFT").length;
  const closedCount = jobs.filter((job) => ["FILLED", "EXPIRED", "CANCELLED"].includes(job.status)).length;

  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Active vacancies" value={activeCount} />
        <Metric label="Drafts" value={draftCount} />
        <Metric label="Closed or filled" value={closedCount} />
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-950">Your vacancies</h2>
          <p className="mt-1 text-sm text-slate-600">
            Confirm active vacancies every 3 days to keep them live in worker search.
          </p>
        </div>
        <Link
          href="/employer/jobs/new"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"
        >
          <Plus className="size-4" />
          Create vacancy
        </Link>
      </div>

      {notice ? (
        <Card className="mt-4 border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">{notice}</Card>
      ) : null}

      {error ? (
        <Card role="alert" className="mt-4 border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800">
          {error}{" "}
          <button
            className="ml-2 font-semibold underline"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Try again
          </button>
        </Card>
      ) : null}

      {loading ? (
        <div className="mt-5 space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : jobs.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            title="No vacancies posted yet"
            description="Create a vacancy with clear compensation, schedule, and location. Preview your draft before publishing."
            action={
              <Link
                href="/employer/jobs/new"
                className="inline-flex h-11 items-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Create your first vacancy
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {jobs.map((job) => {
            const tone =
              job.status === "ACTIVE" ? "emerald" : job.status === "DRAFT" ? "neutral" : "amber";
            const timestampLabel =
              job.status === "ACTIVE"
                ? `Closes ${new Date(job.vacancy_expires_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`
                : `Created ${new Date(job.created_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`;

            return (
              <Card key={job.id} className="p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tone}>{labels[job.status]}</Badge>
                      <span className="text-xs font-medium text-slate-500">{job.job_type.replaceAll("_", " ")}</span>
                      {job.status === "ACTIVE" && (job.reminder_stage ?? 0) >= 1 ? (
                        <Badge tone="amber">Confirmation requested</Badge>
                      ) : null}
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-slate-950">{job.title}</h3>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {compensation(job.pay_amount, job.payment_unit, job.payment_frequency, job.is_negotiable)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-4 text-slate-400" />
                        {job.locality}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-4 text-slate-400" />
                        {job.workers_selected_count ?? 0} of {job.workers_needed} selected
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-4 text-slate-400" />
                        {timestampLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {job.status === "ACTIVE" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending === job.id}
                        onClick={() => void confirmActive(job.id)}
                      >
                        <CheckCircle2 className="size-3.5 text-emerald-700" />
                        Confirm open
                      </Button>
                    ) : null}
                    {!["EXPIRED", "CANCELLED", "FILLED"].includes(job.status) ? (
                      <Link
                        href={`/employer/jobs/${job.id}/edit`}
                        className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                      >
                        Edit
                      </Link>
                    ) : null}
                    <Link
                      href={`/jobs/${job.id}`}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                    >
                      View
                    </Link>
                    <Link
                      href={`/employer/jobs/${job.id}/applicants`}
                      className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      Applicants ({job.applications_count ?? 0})
                    </Link>
                    {(actions[job.status] ?? []).map(([action, label]) => (
                      <Button
                        key={action}
                        size="sm"
                        variant={action === "cancel" || action === "fill" ? "outline" : "default"}
                        disabled={pending === job.id}
                        onClick={() =>
                          action === "cancel" || action === "fill"
                            ? setConfirming({ id: job.id, action })
                            : void changeStatus(job.id, action)
                        }
                      >
                        {pending === job.id ? "Saving…" : label}
                      </Button>
                    ))}
                  </div>
                </div>

                {confirming?.id === job.id ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm">
                    <span>
                      {confirming.action === "fill"
                        ? "Mark this vacancy as filled? Workers will no longer see it in search."
                        : "Cancel this vacancy? It will be removed from public search."}
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={pending === job.id} onClick={() => setConfirming(null)}>
                        Keep vacancy
                      </Button>
                      <Button size="sm" disabled={pending === job.id} onClick={() => void changeStatus(job.id, confirming.action)}>
                        {pending === job.id ? "Saving…" : "Confirm"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
    </Card>
  );
}
