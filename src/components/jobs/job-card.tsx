import Link from "next/link";
import { BadgeCheck, BedDouble, MapPin, Users, Utensils, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { JobSaveButton } from "@/components/jobs/job-save-button";
import type { JobType, PaymentFrequency, PaymentUnit } from "@/types/database";

export type JobCardData = {
  id: string;
  title: string;
  business_name: string;
  employer_verified: boolean;
  category_name: string;
  job_type: JobType;
  workers_needed: number;
  locality: string;
  pay_amount: number | null;
  payment_unit: PaymentUnit;
  payment_frequency: PaymentFrequency;
  is_negotiable: boolean;
  has_food: boolean;
  has_accommodation: boolean;
  distance_km: number | null;
  published_at: string | null;
};

const typeLabel: Record<JobType, string> = {
  ONE_DAY: "One day",
  TEMPORARY: "Temporary",
  WEEKEND: "Weekend",
  PART_TIME: "Part time",
  FULL_TIME: "Full time",
  RECURRING: "Recurring",
  URGENT: "Urgent",
};

const unitLabel: Record<PaymentUnit, string> = {
  PER_HOUR: "hour",
  PER_SHIFT: "shift",
  PER_DAY: "day",
  PER_WEEK: "week",
  PER_MONTH: "month",
  NEGOTIABLE: "",
};

const frequencyLabel: Record<PaymentFrequency, string> = {
  AFTER_SHIFT: "after shift",
  DAILY: "daily",
  WEEKLY: "weekly",
  BIWEEKLY: "every 2 weeks",
  MONTHLY: "monthly",
  NEGOTIABLE: "to be agreed",
};

export function compensation(
  amount: number | null,
  unit: PaymentUnit,
  frequency: PaymentFrequency,
  negotiable: boolean,
) {
  if (negotiable) return "Compensation negotiable";
  return `₹${Number(amount).toLocaleString("en-IN")} / ${unitLabel[unit]} · paid ${frequencyLabel[frequency]}`;
}

export function JobCard({
  job,
  saved = false,
  onRemoved,
}: {
  job: JobCardData;
  saved?: boolean;
  onRemoved?: () => void;
}) {
  const isUrgent = job.job_type === "URGENT";
  return (
    <Card className="group p-5 transition-all hover:border-emerald-300 hover:shadow-md sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={isUrgent ? "rose" : "emerald"}>
              {isUrgent ? <Zap aria-hidden="true" className="size-3" /> : null}
              {typeLabel[job.job_type]}
            </Badge>
            <Badge tone="neutral">{job.category_name}</Badge>
          </div>
          <Link
            href={`/jobs/${job.id}`}
            className="mt-3 block text-lg font-semibold tracking-tight text-slate-950 transition-colors group-hover:text-emerald-800"
          >
            {job.title}
          </Link>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-600">
            <span>{job.business_name}</span>
            {job.employer_verified ? (
              <BadgeCheck
                aria-label="Verified employer"
                className="size-4 shrink-0 text-emerald-700"
              />
            ) : (
              <span className="text-xs font-normal text-slate-400">· Unverified business</span>
            )}
          </p>
        </div>
        <JobSaveButton
          jobId={job.id}
          initiallySaved={saved}
          onSavedChange={(isSaved) => {
            if (!isSaved) onRemoved?.();
          }}
        />
      </div>

      <p className="mt-4 text-base font-bold text-slate-950">
        {compensation(job.pay_amount, job.payment_unit, job.payment_frequency, job.is_negotiable)}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-4 text-slate-400" />
          {job.locality}
          {job.distance_km !== null ? ` · ${job.distance_km.toFixed(1)} km` : ""}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-4 text-slate-400" />
          {job.workers_needed} {job.workers_needed === 1 ? "position" : "positions"}
        </span>
        {job.has_food ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-800">
            <Utensils className="size-4" />
            Food
          </span>
        ) : null}
        {job.has_accommodation ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-800">
            <BedDouble className="size-4" />
            Stay
          </span>
        ) : null}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <span className="text-xs text-slate-400">
          {job.published_at
            ? `Posted ${new Date(job.published_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}`
            : "Active vacancy"}
        </span>
        <Link
          href={`/jobs/${job.id}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
        >
          View details
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </Card>
  );
}
