import { z } from "zod";
import type { JobStatus } from "@/types/database";

export const jobTypeValues = ["ONE_DAY", "TEMPORARY", "WEEKEND", "PART_TIME", "FULL_TIME", "RECURRING", "URGENT"] as const;
export const paymentUnitValues = ["PER_HOUR", "PER_SHIFT", "PER_DAY", "PER_WEEK", "PER_MONTH", "NEGOTIABLE"] as const;
export const paymentFrequencyValues = ["AFTER_SHIFT", "DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "NEGOTIABLE"] as const;

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const localTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const validLocalDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const bengaluruDateTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).refine((value) => {
  const [date, time] = value.split("T");
  return validLocalDate(date) && localTimeSchema.safeParse(time).success;
}, "Enter a valid date and time.");
const textList = (limit: number, itemLength: number) => z.array(z.string().trim().min(1).max(itemLength)).max(limit);

const specificScheduleSchema = z.object({
  kind: z.literal("SPECIFIC"),
  workDate: localDateSchema,
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  endDayOffset: z.union([z.literal(0), z.literal(1)]),
  breakMinutes: z.number().int().min(0).max(240),
}).superRefine((value, context) => {
  const [startHour, startMinute] = value.startTime.split(":").map(Number);
  const [endHour, endMinute] = value.endTime.split(":").map(Number);
  const duration = (endHour * 60 + endMinute) - (startHour * 60 + startMinute) + value.endDayOffset * 1440;
  if (!validLocalDate(value.workDate)) {
    context.addIssue({ code: "custom", message: "Enter a valid work date.", path: ["workDate"] });
  }
  if (duration <= 0 || duration > 1440) {
    context.addIssue({ code: "custom", message: "Shift end must be after shift start and within 24 hours.", path: ["endTime"] });
  }
});

const recurringScheduleSchema = z.object({
  kind: z.literal("RECURRING"),
  startTime: localTimeSchema,
  endTime: localTimeSchema,
  recurrenceStartDate: localDateSchema,
  recurrenceUntil: localDateSchema,
  recurrenceDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  breakMinutes: z.number().int().min(0).max(240),
}).superRefine((value, context) => {
  if (value.startTime === value.endTime) {
    context.addIssue({ code: "custom", message: "Recurring shift start and end times must differ.", path: ["endTime"] });
  }
  if (!validLocalDate(value.recurrenceStartDate) || !validLocalDate(value.recurrenceUntil)) {
    context.addIssue({ code: "custom", message: "Enter valid recurring dates.", path: ["recurrenceStartDate"] });
  }
  if (value.recurrenceStartDate > value.recurrenceUntil) {
    context.addIssue({ code: "custom", message: "End date must be on or after the first date.", path: ["recurrenceUntil"] });
  }
  if (new Set(value.recurrenceDays).size !== value.recurrenceDays.length) {
    context.addIssue({ code: "custom", message: "Choose each recurring day once.", path: ["recurrenceDays"] });
  }
});

const flexibleScheduleSchema = z.object({
  kind: z.literal("FLEXIBLE"),
  breakMinutes: z.number().int().min(0).max(240),
});

export const jobScheduleSchema = z.discriminatedUnion("kind", [
  specificScheduleSchema,
  recurringScheduleSchema,
  flexibleScheduleSchema,
]);

const jobPayloadBaseSchema = z.object({
  categoryId: z.string().uuid(),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(20).max(5000),
  jobType: z.enum(jobTypeValues),
  workersNeeded: z.number().int().min(1).max(100),
  address: z.string().trim().min(5).max(240),
  locality: z.string().trim().min(2).max(80),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  payAmount: z.number().positive().nullable(),
  paymentUnit: z.enum(paymentUnitValues),
  paymentFrequency: z.enum(paymentFrequencyValues),
  isNegotiable: z.boolean(),
  hasFood: z.boolean(),
  hasAccommodation: z.boolean(),
  applicationDeadline: bengaluruDateTimeSchema,
  vacancyExpiresAt: bengaluruDateTimeSchema,
  schedules: z.array(jobScheduleSchema).min(1).max(50),
  requirements: z.object({
    requiredSkills: textList(20, 60),
    minimumExperienceYears: z.number().min(0).max(60).nullable(),
    languageRequirements: textList(10, 60),
    ageMinimum: z.number().int().min(18).max(100).nullable(),
    additionalRequirements: z.string().trim().max(1000).nullable(),
  }),
});

export const jobPayloadSchema = jobPayloadBaseSchema.superRefine((value, context) => {
  if ((value.latitude === null) !== (value.longitude === null)) {
    context.addIssue({ code: "custom", message: "Provide both location coordinates or leave both blank.", path: ["latitude"] });
  }
  if (!value.isNegotiable && (value.payAmount === null || value.payAmount <= 0)) {
    context.addIssue({ code: "custom", message: "Enter compensation or mark it as negotiable.", path: ["payAmount"] });
  }
  if (value.paymentUnit === "NEGOTIABLE" && !value.isNegotiable) {
    context.addIssue({ code: "custom", message: "Mark compensation as negotiable when the unit is negotiable.", path: ["paymentUnit"] });
  }
  const applicationDeadline = new Date(`${value.applicationDeadline}:00+05:30`);
  const vacancyExpiresAt = new Date(`${value.vacancyExpiresAt}:00+05:30`);
  if (Number.isNaN(applicationDeadline.getTime()) || applicationDeadline <= new Date()) {
    context.addIssue({ code: "custom", message: "Application deadline must be in the future.", path: ["applicationDeadline"] });
  }
  if (Number.isNaN(vacancyExpiresAt.getTime()) || vacancyExpiresAt <= applicationDeadline) {
    context.addIssue({ code: "custom", message: "Vacancy expiry must be after the application deadline.", path: ["vacancyExpiresAt"] });
  }
});

export const createJobRequestSchema = z.object({
  job: jobPayloadSchema,
});

export const searchJobsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().uuid().optional(),
  locality: z.string().trim().min(2).max(80).optional(),
  jobType: z.enum(jobTypeValues).optional(),
  minPay: z.coerce.number().positive().optional(),
  maxPay: z.coerce.number().positive().optional(),
  startDate: localDateSchema.refine(validLocalDate, "Enter a valid start date.").optional(),
  verifiedOnly: z.enum(["true", "false"]).optional(),
  urgentOnly: z.enum(["true", "false"]).optional(),
  food: z.enum(["true", "false"]).optional(),
  accommodation: z.enum(["true", "false"]).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().positive().max(100).optional(),
  sort: z.enum(["newest", "nearest", "pay"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
}).superRefine((value, context) => {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) {
    context.addIssue({ code: "custom", message: "Provide both location coordinates.", path: ["latitude"] });
  }
  if (value.sort === "nearest" && (value.latitude === undefined || value.longitude === undefined)) {
    context.addIssue({ code: "custom", message: "Choose your location before sorting by distance.", path: ["sort"] });
  }
  if (value.radiusKm !== undefined && (value.latitude === undefined || value.longitude === undefined)) {
    context.addIssue({ code: "custom", message: "Choose your location before filtering by distance.", path: ["radiusKm"] });
  }
  if (value.minPay !== undefined && value.maxPay !== undefined && value.minPay > value.maxPay) {
    context.addIssue({ code: "custom", message: "Minimum pay must not exceed maximum pay.", path: ["minPay"] });
  }
  if (value.startDate && !validLocalDate(value.startDate)) {
    context.addIssue({ code: "custom", message: "Enter a valid start date.", path: ["startDate"] });
  }
});

const allowedTransitions: Record<JobStatus, readonly string[]> = {
  DRAFT: ["publish", "cancel"],
  ACTIVE: ["pause", "fill", "cancel"],
  PAUSED: ["reactivate", "fill", "cancel"],
  FILLED: [],
  EXPIRED: [],
  CANCELLED: [],
  UNDER_REVIEW: [],
};

export function canTransitionJobStatus(status: JobStatus, action: string) {
  return allowedTransitions[status].includes(action);
}

export function toUtcFromBengaluruLocal(value: string) {
  return new Date(`${value}:00+05:30`).toISOString();
}
