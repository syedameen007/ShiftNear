"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/empty-state";
import { Select, Textarea } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { compensation } from "@/components/jobs/job-card";
import type { Job, JobCategory, JobRequirements, JobSchedule, JobType, PaymentFrequency, PaymentUnit } from "@/types/database";

type Values = {
  categoryId: string;
  title: string;
  description: string;
  jobType: JobType;
  workersNeeded: string;
  address: string;
  locality: string;
  latitude: string;
  longitude: string;
  payAmount: string;
  paymentUnit: PaymentUnit;
  paymentFrequency: PaymentFrequency;
  isNegotiable: boolean;
  hasFood: boolean;
  hasAccommodation: boolean;
  applicationDeadline: string;
  vacancyExpiresAt: string;
  kind: "SPECIFIC" | "RECURRING" | "FLEXIBLE";
  workDate: string;
  startTime: string;
  endTime: string;
  endDayOffset: boolean;
  recurrenceStartDate: string;
  recurrenceUntil: string;
  recurrenceDays: number[];
  breakMinutes: string;
  requiredSkills: string;
  minimumExperienceYears: string;
  languageRequirements: string;
  ageMinimum: string;
  additionalRequirements: string;
};

type Category = Pick<JobCategory, "id" | "name">;
type Detail = {
  job: Omit<Job, "owner_id" | "business_id">;
  category: Category | null;
  schedules: JobSchedule[];
  requirements: JobRequirements | null;
};

const datePart = (value: Date, field: "year" | "month" | "day" | "hour" | "minute") =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(value)
    .find((part) => part.type === field)?.value ?? "00";

function localWallTime(date: Date) {
  return `${datePart(date, "year")}-${datePart(date, "month")}-${datePart(date, "day")}T${datePart(date, "hour")}:${datePart(date, "minute")}`;
}

function localWallDate(date: Date) {
  return `${datePart(date, "year")}-${datePart(date, "month")}-${datePart(date, "day")}`;
}

function defaultValues(): Values {
  const deadline = new Date(Date.now() + 86400000);
  deadline.setMinutes(0, 0, 0);
  const expiry = new Date(Date.now() + 8 * 86400000);
  expiry.setMinutes(0, 0, 0);
  return {
    categoryId: "",
    title: "",
    description: "",
    jobType: "PART_TIME",
    workersNeeded: "1",
    address: "",
    locality: "Whitefield",
    latitude: "",
    longitude: "",
    payAmount: "",
    paymentUnit: "PER_SHIFT",
    paymentFrequency: "AFTER_SHIFT",
    isNegotiable: false,
    hasFood: false,
    hasAccommodation: false,
    applicationDeadline: localWallTime(deadline),
    vacancyExpiresAt: localWallTime(expiry),
    kind: "SPECIFIC",
    workDate: localWallDate(new Date(Date.now() + 2 * 86400000)),
    startTime: "09:00",
    endTime: "17:00",
    endDayOffset: false,
    recurrenceStartDate: localWallDate(new Date(Date.now() + 2 * 86400000)),
    recurrenceUntil: localWallDate(new Date(Date.now() + 30 * 86400000)),
    recurrenceDays: [1, 2, 3, 4, 5],
    breakMinutes: "0",
    requiredSkills: "",
    minimumExperienceYears: "",
    languageRequirements: "",
    ageMinimum: "18",
    additionalRequirements: "",
  };
}

function fromDetail(detail: Detail): Values {
  const v = defaultValues();
  const j = detail.job;
  const s = detail.schedules[0];
  const req = detail.requirements;
  const timeAt = (value: string | null) =>
    value ? `${datePart(new Date(value), "hour")}:${datePart(new Date(value), "minute")}` : "09:00";

  return {
    ...v,
    categoryId: j.category_id,
    title: j.title,
    description: j.description,
    jobType: j.job_type,
    workersNeeded: String(j.workers_needed),
    address: j.address,
    locality: j.locality,
    latitude: j.latitude === null ? "" : String(j.latitude),
    longitude: j.longitude === null ? "" : String(j.longitude),
    payAmount: j.pay_amount === null ? "" : String(j.pay_amount),
    paymentUnit: j.payment_unit,
    paymentFrequency: j.payment_frequency,
    isNegotiable: j.is_negotiable,
    hasFood: j.has_food,
    hasAccommodation: j.has_accommodation,
    applicationDeadline: localWallTime(new Date(j.application_deadline)),
    vacancyExpiresAt: localWallTime(new Date(j.vacancy_expires_at)),
    kind: s?.kind ?? "FLEXIBLE",
    workDate: s?.work_date ?? (s?.start_at ? localWallDate(new Date(s.start_at)) : v.workDate),
    startTime: s?.kind === "SPECIFIC" ? timeAt(s.start_at) : s?.start_time?.slice(0, 5) ?? v.startTime,
    endTime: s?.kind === "SPECIFIC" ? timeAt(s.end_at) : s?.end_time?.slice(0, 5) ?? v.endTime,
    endDayOffset:
      s?.kind === "SPECIFIC"
        ? Boolean(s.start_at && s.end_at && localWallDate(new Date(s.start_at)) !== localWallDate(new Date(s.end_at)))
        : Boolean(s?.ends_next_day),
    recurrenceStartDate: s?.recurrence_start_date ?? v.recurrenceStartDate,
    recurrenceUntil: s?.recurrence_until ?? v.recurrenceUntil,
    recurrenceDays: s?.recurrence_days ?? v.recurrenceDays,
    breakMinutes: String(s?.break_duration_minutes ?? 0),
    requiredSkills: req?.required_skills.join(", ") ?? "",
    minimumExperienceYears:
      req?.minimum_experience_years === null || req?.minimum_experience_years === undefined
        ? ""
        : String(req.minimum_experience_years),
    languageRequirements: req?.language_requirements.join(", ") ?? "",
    ageMinimum: req?.age_minimum === null || req?.age_minimum === undefined ? "" : String(req.age_minimum),
    additionalRequirements: req?.additional_requirements ?? "",
  };
}

const list = (text: string) =>
  text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const dayOptions: Array<[number, string]> = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [0, "Sun"],
];

export function VacancyForm({ jobId }: { jobId?: string }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => defaultValues());
  const [categories, setCategories] = useState<Category[]>([]);
  const [ready, setReady] = useState(!jobId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    fetch("/api/v1/job-categories")
      .then((r) => r.json())
      .then((d: { categories?: Category[] }) => setCategories(d.categories ?? []))
      .catch(() => setError("Job categories could not be loaded."));
    if (jobId) {
      fetch(`/api/v1/jobs/${jobId}`)
        .then(async (r) => {
          const detail = (await r.json()) as Detail & { error?: string };
          if (!r.ok) throw new Error(detail.error ?? "Vacancy could not be loaded.");
          setValues(fromDetail(detail));
        })
        .catch((e: unknown) => setError(e instanceof Error ? e.message : "Vacancy could not be loaded."))
        .finally(() => setReady(true));
    }
  }, [jobId]);

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function locate() {
    if (!navigator.geolocation) {
      setError("Location access is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setValues((v) => ({
          ...v,
          latitude: String(Number(p.coords.latitude.toFixed(6))),
          longitude: String(Number(p.coords.longitude.toFixed(6))),
        })),
      () => setError("Location permission was not granted. You can enter coordinates manually."),
      { timeout: 10000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    const schedule =
      values.kind === "SPECIFIC"
        ? {
            kind: "SPECIFIC",
            workDate: values.workDate,
            startTime: values.startTime,
            endTime: values.endTime,
            endDayOffset: values.endDayOffset ? 1 : 0,
            breakMinutes: Number(values.breakMinutes),
          }
        : values.kind === "RECURRING"
          ? {
              kind: "RECURRING",
              startTime: values.startTime,
              endTime: values.endTime,
              recurrenceStartDate: values.recurrenceStartDate,
              recurrenceUntil: values.recurrenceUntil,
              recurrenceDays: values.recurrenceDays,
              breakMinutes: Number(values.breakMinutes),
            }
          : { kind: "FLEXIBLE", breakMinutes: Number(values.breakMinutes) };

    const job = {
      categoryId: values.categoryId,
      title: values.title,
      description: values.description,
      jobType: values.jobType,
      workersNeeded: Number(values.workersNeeded),
      address: values.address,
      locality: values.locality,
      latitude: values.latitude === "" ? null : Number(values.latitude),
      longitude: values.longitude === "" ? null : Number(values.longitude),
      payAmount: values.payAmount === "" ? null : Number(values.payAmount),
      paymentUnit: values.paymentUnit,
      paymentFrequency: values.paymentFrequency,
      isNegotiable: values.isNegotiable,
      hasFood: values.hasFood,
      hasAccommodation: values.hasAccommodation,
      applicationDeadline: values.applicationDeadline,
      vacancyExpiresAt: values.vacancyExpiresAt,
      schedules: [schedule],
      requirements: {
        requiredSkills: list(values.requiredSkills),
        minimumExperienceYears: values.minimumExperienceYears === "" ? null : Number(values.minimumExperienceYears),
        languageRequirements: list(values.languageRequirements),
        ageMinimum: values.ageMinimum === "" ? null : Number(values.ageMinimum),
        additionalRequirements: values.additionalRequirements.trim() || null,
      },
    };

    try {
      const response = await fetch(jobId ? `/api/v1/jobs/${jobId}` : "/api/v1/jobs", {
        method: jobId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job }),
      });
      const result = (await response.json()) as { error?: string; jobId?: string };
      if (!response.ok) throw new Error(result.error ?? "Vacancy could not be saved.");
      router.push("/employer/jobs");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vacancy could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <CardSkeleton className="mt-8" lines={6} />;

  const selectedCategory = categories.find((c) => c.id === values.categoryId)?.name ?? "Category";

  return (
    <form onSubmit={submit} className="mt-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Create a clear, accurate vacancy in under 2 minutes.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setPreviewMode((v) => !v)}>
          <Eye className="size-4" />
          {previewMode ? "Back to editor" : "Preview listing"}
        </Button>
      </div>

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800">
          {error}
        </Card>
      ) : null}

      {previewMode ? (
        <Card className="p-6 sm:p-8">
          <div className="flex flex-wrap gap-2">
            <Badge tone="emerald">{values.jobType.replaceAll("_", " ")}</Badge>
            <Badge tone="neutral">{selectedCategory}</Badge>
          </div>
          <h2 className="mt-4 text-2xl font-bold text-slate-950">{values.title || "Untitled vacancy"}</h2>
          <p className="mt-2 text-lg font-semibold text-emerald-800">
            {compensation(
              values.payAmount ? Number(values.payAmount) : null,
              values.paymentUnit,
              values.paymentFrequency,
              values.isNegotiable,
            )}
          </p>
          <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-700">
            {values.description || "No description entered yet."}
          </p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm text-slate-600">
            <span>
              <strong>Area:</strong> {values.address || "Address pending"}, {values.locality}
            </span>
            <span>
              <strong>Positions:</strong> {values.workersNeeded}
            </span>
          </div>
        </Card>
      ) : (
        <>
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-950">Vacancy basics</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">
                Job title
                <Input
                  required
                  minLength={3}
                  maxLength={100}
                  className="mt-1.5"
                  value={values.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Weekend café assistant"
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Category
                <Select
                  required
                  className="mt-1.5"
                  value={values.categoryId}
                  onChange={(e) => set("categoryId", e.target.value)}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-sm font-medium text-slate-800">
                Work type
                <Select
                  className="mt-1.5"
                  value={values.jobType}
                  onChange={(e) => set("jobType", e.target.value as JobType)}
                >
                  {[
                    ["ONE_DAY", "One day"],
                    ["TEMPORARY", "Temporary"],
                    ["WEEKEND", "Weekend"],
                    ["PART_TIME", "Part time"],
                    ["FULL_TIME", "Full time"],
                    ["RECURRING", "Recurring"],
                    ["URGENT", "Urgent"],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-sm font-medium text-slate-800">
                Workers needed
                <Input
                  required
                  className="mt-1.5"
                  type="number"
                  min="1"
                  max="100"
                  value={values.workersNeeded}
                  onChange={(e) => set("workersNeeded", e.target.value)}
                />
              </label>
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">
                Description
                <Textarea
                  required
                  minLength={20}
                  maxLength={5000}
                  className="mt-1.5 min-h-32"
                  value={values.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="Describe the work, responsibilities, and what a typical shift looks like."
                />
              </label>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-950">Where people will work</h2>
            <p className="mt-1 text-sm text-slate-600">
              Listings are currently focused on Whitefield, Marathahalli and Brookefield.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">
                Street address
                <Input
                  required
                  minLength={5}
                  className="mt-1.5"
                  value={values.address}
                  onChange={(e) => set("address", e.target.value)}
                  placeholder="Building, road and area"
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Locality
                <Input
                  required
                  minLength={2}
                  className="mt-1.5"
                  value={values.locality}
                  onChange={(e) => set("locality", e.target.value)}
                  placeholder="Whitefield"
                />
              </label>
              <div>
                <span className="text-sm font-medium text-slate-800">
                  Map location <span className="font-normal text-slate-500">(optional)</span>
                </span>
                <Button type="button" variant="outline" className="mt-1.5 w-full" onClick={locate}>
                  <MapPin className="size-4 text-emerald-700" />
                  Use this device’s location
                </Button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Input
                    aria-label="Latitude"
                    type="number"
                    step="any"
                    placeholder="Latitude"
                    value={values.latitude}
                    onChange={(e) => set("latitude", e.target.value)}
                  />
                  <Input
                    aria-label="Longitude"
                    type="number"
                    step="any"
                    placeholder="Longitude"
                    value={values.longitude}
                    onChange={(e) => set("longitude", e.target.value)}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-950">Shift schedule</h2>
            <p className="mt-1 text-sm text-slate-600">Times use Bengaluru time (IST).</p>
            <label className="mt-4 block max-w-sm text-sm font-medium text-slate-800">
              Schedule type
              <Select
                className="mt-1.5"
                value={values.kind}
                onChange={(e) => set("kind", e.target.value as Values["kind"])}
              >
                <option value="SPECIFIC">Specific date and time</option>
                <option value="RECURRING">Repeating days</option>
                <option value="FLEXIBLE">Flexible schedule</option>
              </Select>
            </label>

            {values.kind !== "FLEXIBLE" ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {values.kind === "SPECIFIC" ? (
                  <label className="text-sm font-medium text-slate-800">
                    Work date
                    <Input
                      required
                      className="mt-1.5"
                      type="date"
                      value={values.workDate}
                      onChange={(e) => set("workDate", e.target.value)}
                    />
                  </label>
                ) : (
                  <>
                    <label className="text-sm font-medium text-slate-800">
                      First date
                      <Input
                        required
                        className="mt-1.5"
                        type="date"
                        value={values.recurrenceStartDate}
                        onChange={(e) => set("recurrenceStartDate", e.target.value)}
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-800">
                      Last date
                      <Input
                        required
                        className="mt-1.5"
                        type="date"
                        value={values.recurrenceUntil}
                        onChange={(e) => set("recurrenceUntil", e.target.value)}
                      />
                    </label>
                  </>
                )}
                <label className="text-sm font-medium text-slate-800">
                  Start time
                  <Input
                    required
                    className="mt-1.5"
                    type="time"
                    value={values.startTime}
                    onChange={(e) => set("startTime", e.target.value)}
                  />
                </label>
                <label className="text-sm font-medium text-slate-800">
                  End time
                  <Input
                    required
                    className="mt-1.5"
                    type="time"
                    value={values.endTime}
                    onChange={(e) => set("endTime", e.target.value)}
                  />
                </label>
                {values.kind === "SPECIFIC" ? (
                  <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-emerald-700"
                      checked={values.endDayOffset}
                      onChange={(e) => set("endDayOffset", e.target.checked)}
                    />
                    This shift ends the next day (overnight)
                  </label>
                ) : (
                  <fieldset className="sm:col-span-2">
                    <legend className="text-sm font-medium text-slate-800">Repeats on</legend>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {dayOptions.map(([day, label]) => (
                        <label key={day} className="flex items-center gap-1.5 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            className="size-4 accent-emerald-700"
                            checked={values.recurrenceDays.includes(day)}
                            onChange={(e) =>
                              set(
                                "recurrenceDays",
                                e.target.checked
                                  ? [...values.recurrenceDays, day]
                                  : values.recurrenceDays.filter((d) => d !== day),
                              )
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            ) : null}

            <label className="mt-4 block max-w-xs text-sm font-medium text-slate-800">
              Break duration (minutes)
              <Input
                className="mt-1.5"
                type="number"
                min="0"
                max="240"
                value={values.breakMinutes}
                onChange={(e) => set("breakMinutes", e.target.value)}
              />
            </label>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-950">Compensation and benefits</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800">
                Pay amount (₹)
                <Input
                  className="mt-1.5"
                  type="number"
                  step="0.01"
                  min="1"
                  disabled={values.isNegotiable}
                  required={!values.isNegotiable}
                  value={values.payAmount}
                  onChange={(e) => set("payAmount", e.target.value)}
                  placeholder="e.g. 800"
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Pay unit
                <Select
                  className="mt-1.5"
                  value={values.paymentUnit}
                  onChange={(e) => set("paymentUnit", e.target.value as PaymentUnit)}
                >
                  {[
                    ["PER_HOUR", "Per hour"],
                    ["PER_SHIFT", "Per shift"],
                    ["PER_DAY", "Per day"],
                    ["PER_WEEK", "Per week"],
                    ["PER_MONTH", "Per month"],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="text-sm font-medium text-slate-800">
                Payment timing
                <Select
                  className="mt-1.5"
                  value={values.paymentFrequency}
                  onChange={(e) => set("paymentFrequency", e.target.value as PaymentFrequency)}
                >
                  {[
                    ["AFTER_SHIFT", "After each shift"],
                    ["DAILY", "Daily"],
                    ["WEEKLY", "Weekly"],
                    ["BIWEEKLY", "Every two weeks"],
                    ["MONTHLY", "Monthly"],
                  ].map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald-700"
                  checked={values.isNegotiable}
                  onChange={(e) => {
                    set("isNegotiable", e.target.checked);
                    if (e.target.checked) set("paymentUnit", "NEGOTIABLE");
                    else if (values.paymentUnit === "NEGOTIABLE") set("paymentUnit", "PER_SHIFT");
                  }}
                />
                Compensation is negotiable
              </label>
              <div className="flex flex-wrap gap-5 text-sm text-slate-700 sm:col-span-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-emerald-700"
                    checked={values.hasFood}
                    onChange={(e) => set("hasFood", e.target.checked)}
                  />
                  Food provided
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-emerald-700"
                    checked={values.hasAccommodation}
                    onChange={(e) => set("hasAccommodation", e.target.checked)}
                  />
                  Accommodation provided
                </label>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-slate-950">Requirements and dates</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800">
                Required skills <span className="font-normal text-slate-500">(comma separated)</span>
                <Input
                  className="mt-1.5"
                  value={values.requiredSkills}
                  onChange={(e) => set("requiredSkills", e.target.value)}
                  placeholder="Customer service, Billing"
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Languages <span className="font-normal text-slate-500">(comma separated)</span>
                <Input
                  className="mt-1.5"
                  value={values.languageRequirements}
                  onChange={(e) => set("languageRequirements", e.target.value)}
                  placeholder="Kannada, English, Hindi"
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Minimum experience in years
                <Input
                  className="mt-1.5"
                  type="number"
                  step="0.5"
                  min="0"
                  max="60"
                  value={values.minimumExperienceYears}
                  onChange={(e) => set("minimumExperienceYears", e.target.value)}
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Minimum age
                <Input
                  className="mt-1.5"
                  type="number"
                  min="18"
                  max="100"
                  value={values.ageMinimum}
                  onChange={(e) => set("ageMinimum", e.target.value)}
                />
              </label>
              <label className="text-sm font-medium text-slate-800 sm:col-span-2">
                Other requirements
                <Textarea
                  maxLength={1000}
                  className="mt-1.5 min-h-20"
                  value={values.additionalRequirements}
                  onChange={(e) => set("additionalRequirements", e.target.value)}
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Apply by <span className="font-normal text-slate-500">(IST)</span>
                <Input
                  required
                  className="mt-1.5"
                  type="datetime-local"
                  value={values.applicationDeadline}
                  onChange={(e) => set("applicationDeadline", e.target.value)}
                />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Vacancy closes <span className="font-normal text-slate-500">(IST)</span>
                <Input
                  required
                  className="mt-1.5"
                  type="datetime-local"
                  value={values.vacancyExpiresAt}
                  onChange={(e) => set("vacancyExpiresAt", e.target.value)}
                />
              </label>
            </div>
          </Card>
        </>
      )}

      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
        <p className="max-w-xl text-xs leading-5 text-slate-500">
          This saves as a draft. Review it in your vacancy dashboard, then publish when ready.
        </p>
        <div className="flex gap-3">
          <Button type="button" variant="outline" onClick={() => router.push("/employer/jobs")}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !categories.length}>
            {busy ? "Saving…" : jobId ? "Save changes" : "Save draft"}
          </Button>
        </div>
      </div>
    </form>
  );
}
