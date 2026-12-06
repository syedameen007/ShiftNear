"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  CalendarDays,
  Clock3,
  ExternalLink,
  Flag,
  MapPin,
  MessageSquare,
  Users,
  Utensils,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { JobApplicationAction } from "@/components/applications/job-application-action";
import { JobSaveButton } from "@/components/jobs/job-save-button";
import { compensation } from "@/components/jobs/job-card";
import type { Job, JobCategory, JobRequirements, JobSchedule } from "@/types/database";

type Detail = {
  job: Omit<Job, "owner_id" | "business_id">;
  category: Pick<JobCategory, "id" | "name" | "slug" | "icon"> | null;
  schedules: JobSchedule[];
  requirements: Pick<
    JobRequirements,
    "required_skills" | "minimum_experience_years" | "language_requirements" | "age_minimum" | "additional_requirements"
  > | null;
};

const fmtDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value))
    : "Flexible";

const fmtTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      )
    : "";

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function JobDetail({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    fetch(`/api/v1/jobs/${jobId}`)
      .then(async (r) => {
        const data = (await r.json()) as Detail & { error?: string };
        if (!r.ok) throw new Error(data.error ?? "Vacancy could not be loaded.");
        setDetail(data);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Vacancy could not be loaded."));
  }, [jobId]);

  async function openChat() {
    setChatBusy(true);
    setChatError("");
    try {
      const res = await fetch("/api/v1/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = (await res.json()) as { conversation?: { id: string }; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Apply first to message this employer.");
      router.push(`/messages?conversation=${data.conversation?.id ?? ""}`);
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Could not open chat.");
    } finally {
      setChatBusy(false);
    }
  }

  async function submitReport() {
    setReportMessage("");
    try {
      const res = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: "JOB",
          targetId: jobId,
          reason: reportReason,
          details: reportDetails || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not submit report.");
      setReportMessage("Thank you. Our moderation team will review this vacancy.");
      setReportOpen(false);
      setReportReason("");
      setReportDetails("");
    } catch (e) {
      setReportMessage(e instanceof Error ? e.message : "Sign in to report a listing.");
    }
  }

  if (error) {
    return (
      <Card className="mt-8 p-8">
        <h1 className="text-xl font-semibold text-slate-950">Vacancy unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <Link className="mt-5 inline-block text-sm font-semibold text-emerald-700 hover:underline" href="/jobs">
          ← Back to job search
        </Link>
      </Card>
    );
  }

  if (!detail) {
    return (
      <div className="mt-8 space-y-4">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={3} />
      </div>
    );
  }

  const { job, schedules, requirements } = detail;
  const active =
    job.status === "ACTIVE" &&
    new Date(job.application_deadline) > new Date() &&
    new Date(job.vacancy_expires_at) > new Date();

  const mapsQuery =
    job.latitude !== null && job.longitude !== null
      ? `${job.latitude},${job.longitude}`
      : encodeURIComponent(`${job.address}, ${job.locality}, ${job.city}`);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
      <article className="space-y-5">
        <Card className="p-6 sm:p-8">
          <Link href="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
            <ArrowLeft className="size-4" />
            All vacancies
          </Link>

          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={job.job_type === "URGENT" ? "rose" : "emerald"}>
                  {job.job_type.replaceAll("_", " ")}
                </Badge>
                <Badge tone="neutral">{detail.category?.name ?? "Local work"}</Badge>
                {!active ? <Badge tone="amber">{job.status.toLowerCase()}</Badge> : null}
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{job.title}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-slate-600">
                <span>{job.business_name_snapshot}</span>
                {job.employer_verified_snapshot ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <BadgeCheck aria-label="Verified employer" className="size-4" />
                    Verified business
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">· Unverified</span>
                )}
              </p>
            </div>
            {active ? <JobSaveButton jobId={job.id} /> : null}
          </div>

          <div className="mt-6 rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Compensation</p>
            <p className="mt-1 text-xl font-bold text-slate-950">
              {compensation(job.pay_amount, job.payment_unit, job.payment_frequency, job.is_negotiable)}
            </p>
          </div>

          <p className="mt-5 whitespace-pre-line text-sm leading-7 text-slate-700">{job.description}</p>

          <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
            <div className="flex gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold text-slate-900">Work location</p>
                <p className="mt-1 text-slate-600">
                  {job.address}, {job.locality}, {job.city}
                </p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Open in Google Maps
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
            <div className="flex gap-3">
              <Users className="mt-0.5 size-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold text-slate-900">Workers needed</p>
                <p className="mt-1 text-slate-600">
                  {Math.max(0, job.workers_needed - (job.workers_selected_count ?? 0))} of {job.workers_needed}{" "}
                  positions open
                </p>
              </div>
            </div>
          </div>

          {job.has_food || job.has_accommodation ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {job.has_food ? (
                <Badge tone="emerald">
                  <Utensils className="size-3.5" />
                  Food provided
                </Badge>
              ) : null}
              {job.has_accommodation ? (
                <Badge tone="emerald">
                  <BedDouble className="size-3.5" />
                  Accommodation provided
                </Badge>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card className="p-6 sm:p-8">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-950">
            <CalendarDays className="size-5 text-emerald-700" />
            Shift schedule (IST)
          </h2>
          <div className="mt-4 space-y-3">
            {schedules.map((schedule) => (
              <div key={schedule.id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-4 text-sm">
                <p className="font-semibold text-slate-900">
                  {schedule.kind === "SPECIFIC"
                    ? fmtDate(schedule.start_at)
                    : schedule.kind === "RECURRING"
                      ? `Repeats ${schedule.recurrence_start_date ? `from ${fmtDate(schedule.recurrence_start_date)}` : ""} to ${fmtDate(schedule.recurrence_until)}`
                      : "Flexible schedule"}
                </p>
                {schedule.kind === "RECURRING" ? (
                  <p className="mt-1 text-slate-600">
                    {schedule.recurrence_days.map((d) => dayNames[d]).join(", ")}
                  </p>
                ) : null}
                {schedule.kind !== "FLEXIBLE" ? (
                  <p className="mt-1 flex items-center gap-1.5 text-slate-600">
                    <Clock3 className="size-4 text-slate-400" />
                    {schedule.kind === "SPECIFIC"
                      ? `${fmtTime(schedule.start_at)} – ${fmtTime(schedule.end_at)}`
                      : `${schedule.start_time?.slice(0, 5)} – ${schedule.end_time?.slice(0, 5)}${schedule.ends_next_day ? " (next day)" : ""}`}
                    {schedule.break_duration_minutes ? ` · ${schedule.break_duration_minutes} min break` : ""}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-950">Role requirements</h2>
          <dl className="mt-4 space-y-4 text-sm">
            {requirements?.required_skills.length ? (
              <div>
                <dt className="font-semibold text-slate-800">Skills</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {requirements.required_skills.map((skill) => (
                    <Badge key={skill} tone="neutral">
                      {skill}
                    </Badge>
                  ))}
                </dd>
              </div>
            ) : null}
            {requirements?.minimum_experience_years !== null && requirements?.minimum_experience_years !== undefined ? (
              <div>
                <dt className="font-semibold text-slate-800">Experience</dt>
                <dd className="mt-1 text-slate-600">At least {requirements.minimum_experience_years} years</dd>
              </div>
            ) : null}
            {requirements?.language_requirements.length ? (
              <div>
                <dt className="font-semibold text-slate-800">Languages</dt>
                <dd className="mt-1 text-slate-600">{requirements.language_requirements.join(", ")}</dd>
              </div>
            ) : null}
            {requirements?.age_minimum ? (
              <div>
                <dt className="font-semibold text-slate-800">Minimum age</dt>
                <dd className="mt-1 text-slate-600">{requirements.age_minimum} years</dd>
              </div>
            ) : null}
            {requirements?.additional_requirements ? (
              <div>
                <dt className="font-semibold text-slate-800">Additional details</dt>
                <dd className="mt-1 whitespace-pre-line text-slate-600">{requirements.additional_requirements}</dd>
              </div>
            ) : null}
            {!requirements?.required_skills.length &&
            !requirements?.language_requirements.length &&
            !requirements?.age_minimum &&
            !requirements?.additional_requirements ? (
              <p className="text-slate-600">No special requirements listed. Open to dependable local workers.</p>
            ) : null}
          </dl>
        </Card>
      </article>

      <aside className="h-fit space-y-4 lg:sticky lg:top-20">
        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-950">Apply for this vacancy</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Apply by</dt>
              <dd className="font-medium text-slate-900">{fmtDate(job.application_deadline)}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Vacancy closes</dt>
              <dd className="font-medium text-slate-900">{fmtDate(job.vacancy_expires_at)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Positions open</dt>
              <dd className="font-semibold text-emerald-700">
                {Math.max(0, job.workers_needed - (job.workers_selected_count ?? 0))} of {job.workers_needed}
              </dd>
            </div>
          </dl>

          <JobApplicationAction jobId={job.id} active={active} />

          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={chatBusy}
              onClick={() => void openChat()}
            >
              <MessageSquare className="size-4" />
              {chatBusy ? "Opening chat…" : "Message employer"}
            </Button>
            {chatError ? <p className="mt-2 text-xs text-amber-800">{chatError}</p> : null}
          </div>

          <p className="mt-4 text-xs leading-5 text-slate-500">
            Applications are free. Your phone number and date of birth are never shared publicly.
          </p>
        </Card>

        <Card className="p-4">
          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            className="flex w-full items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-rose-700"
          >
            <Flag className="size-3.5" />
            Report suspicious listing
          </button>
          {reportMessage ? <p className="mt-2 text-center text-xs text-emerald-700">{reportMessage}</p> : null}
          {reportOpen ? (
            <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
              <Input
                placeholder="Reason (e.g. misleading pay, fee demanded)"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
              />
              <Textarea
                placeholder="Optional details for moderators"
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="min-h-16"
              />
              <Button
                type="button"
                variant="danger"
                size="sm"
                className="w-full"
                disabled={reportReason.trim().length < 3}
                onClick={() => void submitReport()}
              >
                Submit report
              </Button>
            </div>
          ) : null}
        </Card>
      </aside>
    </div>
  );
}
