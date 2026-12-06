import Link from "next/link";
import { BadgeCheck, MapPin, Users, Utensils, BedDouble } from "lucide-react";
import { Card } from "@/components/ui/card";
import { JobSaveButton } from "@/components/jobs/job-save-button";
import type { JobType, PaymentUnit, PaymentFrequency } from "@/types/database";

export type JobCardData = {
  id: string; title: string; business_name: string; employer_verified: boolean; category_name: string;
  job_type: JobType; workers_needed: number; locality: string; pay_amount: number | null;
  payment_unit: PaymentUnit; payment_frequency: PaymentFrequency; is_negotiable: boolean;
  has_food: boolean; has_accommodation: boolean; distance_km: number | null; published_at: string | null;
};

const typeLabel: Record<JobType, string> = { ONE_DAY: "One day", TEMPORARY: "Temporary", WEEKEND: "Weekend", PART_TIME: "Part time", FULL_TIME: "Full time", RECURRING: "Recurring", URGENT: "Urgent" };
const unitLabel: Record<PaymentUnit, string> = { PER_HOUR: "hour", PER_SHIFT: "shift", PER_DAY: "day", PER_WEEK: "week", PER_MONTH: "month", NEGOTIABLE: "" };
const frequencyLabel: Record<PaymentFrequency, string> = { AFTER_SHIFT: "after shift", DAILY: "daily", WEEKLY: "weekly", BIWEEKLY: "every two weeks", MONTHLY: "monthly", NEGOTIABLE: "to be agreed" };
export function compensation(amount: number | null, unit: PaymentUnit, frequency: PaymentFrequency, negotiable: boolean) {
  if (negotiable) return "Compensation negotiable";
  return `₹${Number(amount).toLocaleString("en-IN")} / ${unitLabel[unit]} · paid ${frequencyLabel[frequency]}`;
}

export function JobCard({ job, saved = false, onRemoved }: { job: JobCardData; saved?: boolean; onRemoved?: () => void }) {
  return <Card className="p-5 transition hover:border-emerald-300 hover:shadow-md sm:p-6">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800"><span className="rounded-full bg-emerald-50 px-2.5 py-1">{typeLabel[job.job_type]}</span><span className="text-slate-500">{job.category_name}</span></div>
        <Link href={`/jobs/${job.id}`} className="mt-3 block text-lg font-semibold text-slate-950 hover:text-emerald-800">{job.title}</Link>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">{job.business_name}{job.employer_verified && <BadgeCheck aria-label="Verified employer" className="size-4 text-emerald-700" />}</p>
      </div><JobSaveButton jobId={job.id} initiallySaved={saved} onSavedChange={(isSaved) => { if (!isSaved) onRemoved?.(); }} />
    </div>
    <p className="mt-4 text-base font-semibold text-slate-950">{compensation(job.pay_amount, job.payment_unit, job.payment_frequency, job.is_negotiable)}</p>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600"><span className="inline-flex items-center gap-1"><MapPin className="size-4" />{job.locality}{job.distance_km !== null ? ` · ${job.distance_km.toFixed(1)} km` : ""}</span><span className="inline-flex items-center gap-1"><Users className="size-4" />{job.workers_needed} {job.workers_needed === 1 ? "worker" : "workers"}</span>{job.has_food && <span className="inline-flex items-center gap-1"><Utensils className="size-4" />Food</span>}{job.has_accommodation && <span className="inline-flex items-center gap-1"><BedDouble className="size-4" />Accommodation</span>}</div>
    <Link href={`/jobs/${job.id}`} className="mt-5 inline-flex text-sm font-semibold text-emerald-800 hover:underline">View vacancy <span aria-hidden="true" className="ml-1">→</span></Link>
  </Card>;
}
