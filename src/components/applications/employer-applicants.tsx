"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin, MessageSquare, ShieldCheck, UserRound, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, EmptyState } from "@/components/ui/empty-state";
import type { ApplicationStatus, JobStatus, WorkerApplicationSnapshot } from "@/types/database";

type Applicant = {
  id: string;
  status: ApplicationStatus;
  worker_snapshot: WorkerApplicationSnapshot;
  applied_at: string;
};
type Vacancy = {
  id: string;
  title: string;
  status: JobStatus;
  workers_needed: number;
  applications_count: number;
  workers_selected_count: number;
  vacancy_expires_at: string;
};
type Action = "shortlist" | "select" | "reject";
const pageSize = 20;

const statusTone: Record<ApplicationStatus, "blue" | "violet" | "emerald" | "neutral" | "amber" | "rose"> = {
  APPLIED: "blue",
  VIEWED: "blue",
  SHORTLISTED: "violet",
  SELECTED: "emerald",
  REJECTED: "neutral",
  WITHDRAWN: "amber",
  CANCELLED: "rose",
};

const statusLabels: Record<ApplicationStatus, string> = {
  APPLIED: "Applied",
  VIEWED: "Viewed",
  SHORTLISTED: "Shortlisted",
  SELECTED: "Selected",
  REJECTED: "Declined",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};

export function EmployerApplicants({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [job, setJob] = useState<Vacancy | null>(null);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ id: string; action: Action } | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(
    async (pageNumber = 1) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/v1/jobs/${jobId}/applications?page=${pageNumber}`);
        const data = (await response.json()) as {
          job?: Vacancy;
          applications?: Applicant[];
          page?: number;
          total?: number;
          error?: string;
        };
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
    },
    [jobId],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function updateApplication(applicationId: string, action: Action) {
    setPending(applicationId);
    setError("");
    try {
      const response = await fetch(`/api/v1/jobs/${jobId}/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "This application could not be updated.");
      setConfirming(null);
      await load(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This application could not be updated.");
    } finally {
      setPending("");
    }
  }

  async function messageApplicant(applicationId: string) {
    setPending(applicationId);
    try {
      const res = await fetch("/api/v1/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId, applicationId }),
      });
      const data = (await res.json()) as { conversation?: { id: string }; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not start chat.");
      router.push(`/messages?conversation=${data.conversation?.id ?? ""}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start chat.");
    } finally {
      setPending("");
    }
  }

  const selected = job?.workers_selected_count ?? 0;
  const remaining = job ? Math.max(0, job.workers_needed - selected) : 0;

  return (
    <>
      <Link href="/employer/jobs" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
        <ArrowLeft className="size-4" />
        Your vacancies
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">Applicants</h1>
      {job ? (
        <>
          <p className="mt-1.5 text-base font-medium text-slate-600">{job.title}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Metric label="Applications" value={job.applications_count} />
            <Metric label="Workers selected" value={selected} />
            <Metric label="Positions open" value={remaining} />
          </div>
        </>
      ) : null}

      {error ? (
        <Card role="alert" className="mt-6 border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800">
          {error}{" "}
          <button className="ml-2 font-semibold underline" onClick={() => void load(page)}>
            Try again
          </button>
        </Card>
      ) : null}

      {loading ? (
        <div className="mt-6 space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : applicants.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No applications yet"
            description="New worker applications for this vacancy will appear here with their profile snapshot and reliability metrics."
          />
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            {applicants.map((applicant) => {
              const canShortlist = applicant.status === "APPLIED";
              const canSelect =
                (applicant.status === "APPLIED" || applicant.status === "SHORTLISTED") &&
                remaining > 0 &&
                job?.status === "ACTIVE";
              const canReject = applicant.status === "APPLIED" || applicant.status === "SHORTLISTED";

              return (
                <Card key={applicant.id} className="p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone[applicant.status]}>{statusLabels[applicant.status]}</Badge>
                        {applicant.worker_snapshot.reliability_score !== undefined ? (
                          <Badge tone="emerald">
                            <ShieldCheck className="size-3" />
                            Reliability {applicant.worker_snapshot.reliability_score}%
                          </Badge>
                        ) : null}
                        <span className="text-xs text-slate-500">
                          Applied{" "}
                          {new Date(applicant.applied_at).toLocaleDateString("en-IN", {
                            dateStyle: "medium",
                            timeZone: "Asia/Kolkata",
                          })}
                        </span>
                      </div>

                      <h2 className="mt-3 flex items-center gap-2 text-lg font-semibold text-slate-950">
                        <UserRound aria-hidden="true" className="size-5 text-slate-400" />
                        {applicant.worker_snapshot.full_name}
                      </h2>
                      {applicant.worker_snapshot.bio ? (
                        <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-slate-600">
                          {applicant.worker_snapshot.bio}
                        </p>
                      ) : null}
                      {applicant.worker_snapshot.skills.length > 0 ? (
                        <p className="mt-3 text-sm">
                          <span className="font-semibold text-slate-800">Skills:</span>{" "}
                          <span className="text-slate-600">{applicant.worker_snapshot.skills.join(", ")}</span>
                        </p>
                      ) : null}
                      {applicant.worker_snapshot.preferred_localities.length > 0 ? (
                        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
                          <MapPin className="size-4 text-slate-400" />
                          {applicant.worker_snapshot.preferred_localities.join(", ")}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending === applicant.id}
                        onClick={() => void messageApplicant(applicant.id)}
                      >
                        <MessageSquare className="size-3.5" />
                        Message
                      </Button>
                      {canShortlist ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={pending === applicant.id}
                          onClick={() => void updateApplication(applicant.id, "shortlist")}
                        >
                          Shortlist
                        </Button>
                      ) : null}
                      {canSelect ? (
                        <Button
                          size="sm"
                          disabled={pending === applicant.id}
                          onClick={() => setConfirming({ id: applicant.id, action: "select" })}
                        >
                          Select worker
                        </Button>
                      ) : null}
                      {canReject ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={pending === applicant.id}
                          onClick={() => setConfirming({ id: applicant.id, action: "reject" })}
                        >
                          Decline
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {confirming?.id === applicant.id ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
                      <span>
                        {confirming.action === "select"
                          ? `Select ${applicant.worker_snapshot.full_name}? This assigns one of the ${job?.workers_needed ?? 0} available positions.`
                          : `Decline ${applicant.worker_snapshot.full_name} for this vacancy?`}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={pending === applicant.id}
                          onClick={() => setConfirming(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          disabled={pending === applicant.id}
                          onClick={() => void updateApplication(applicant.id, confirming.action)}
                        >
                          {pending === applicant.id
                            ? "Saving…"
                            : confirming.action === "select"
                              ? "Confirm selection"
                              : "Confirm decline"}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                    Worker phone number and date of birth are private and omitted from this profile snapshot.
                  </p>
                </Card>
              );
            })}
          </div>

          {total > pageSize ? (
            <div className="mt-5 flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Page {page} of {Math.ceil(total / pageSize)}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={loading || page <= 1} onClick={() => void load(page - 1)}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading || page >= Math.ceil(total / pageSize)}
                  onClick={() => void load(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 inline-flex items-center gap-2 text-3xl font-bold tracking-tight text-slate-950">
        <Users className="size-5 text-emerald-700" />
        {value}
      </p>
    </Card>
  );
}
