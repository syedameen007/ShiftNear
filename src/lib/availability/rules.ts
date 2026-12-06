import { z } from "zod";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const availabilitySchema = z
  .object({
    kind: z.enum(["DATE", "RECURRING"]),
    date: z.string().regex(dateRegex, "Choose a valid date.").nullable().optional(),
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
    startTime: z.string().regex(timeRegex, "Use HH:MM 24-hour time."),
    endTime: z.string().regex(timeRegex, "Use HH:MM 24-hour time."),
    isAvailable: z.boolean().default(true),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.kind === "DATE" && !val.date) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "Choose a date for this availability entry." });
    }
    if (val.kind === "RECURRING" && (val.dayOfWeek === null || val.dayOfWeek === undefined)) {
      ctx.addIssue({ code: "custom", path: ["dayOfWeek"], message: "Choose a day of the week." });
    }
    if (val.startTime >= val.endTime) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "End time must be after start time." });
    }
  });

export function doTimeWindowsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function formatUtcDateInBengaluru(date: Date): { date: string; time: string; dayOfWeek: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${map.hour}:${map.minute}`,
    dayOfWeek: weekdayMap[map.weekday] ?? 0,
  };
}

export function hasAssignmentConflict(
  entry: { kind: "DATE" | "RECURRING"; date?: string | null; dayOfWeek?: number | null; startTime: string; endTime: string; isAvailable: boolean },
  confirmedShifts: Array<{ startAt: Date; endAt: Date }>,
): boolean {
  if (entry.isAvailable) return false;
  for (const shift of confirmedShifts) {
    const startLocal = formatUtcDateInBengaluru(shift.startAt);
    const endLocal = formatUtcDateInBengaluru(shift.endAt);
    const matchesDay =
      entry.kind === "DATE" ? entry.date === startLocal.date : entry.dayOfWeek === startLocal.dayOfWeek;
    if (!matchesDay) continue;
    const shiftEndTime = endLocal.date === startLocal.date ? endLocal.time : "23:59";
    if (doTimeWindowsOverlap(entry.startTime, entry.endTime, startLocal.time, shiftEndTime)) {
      return true;
    }
  }
  return false;
}
