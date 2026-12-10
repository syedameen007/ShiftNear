import type { ApplicationStatus, JobSchedule, Profile, WorkerApplicationSnapshot, WorkerProfile } from "@/types/database";

type ScheduleLike = Omit<JobSchedule, "start_at" | "end_at" | "created_at"> & {
  start_at: string | Date | null;
  end_at: string | Date | null;
  created_at: string | Date;
};

export type EmployerApplicationAction = "shortlist" | "select" | "reject";

export function nextApplicationStatus(status: ApplicationStatus, action: EmployerApplicationAction): ApplicationStatus | null {
  if (action === "shortlist" && status === "APPLIED") return "SHORTLISTED";
  if (action === "select" && (status === "APPLIED" || status === "SHORTLISTED")) return "SELECTED";
  if (action === "reject" && (status === "APPLIED" || status === "SHORTLISTED")) return "REJECTED";
  return null;
}

export function makeWorkerApplicationSnapshot(profile: Profile & { full_name: string }, worker: WorkerProfile): WorkerApplicationSnapshot {
  return {
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
    bio: worker.bio,
    skills: [...worker.skills],
    preferred_localities: [...worker.preferred_localities],
  };
}

function parseBengaluruDateTime(date: string, time: string | null): Date | null {
  if (!time || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const parsed = new Date(`${date}T${time}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function firstRecurringStart(schedule: ScheduleLike): Date | null {
  const startDate = schedule.recurrence_start_date;
  const endDate = schedule.recurrence_until;
  if (!startDate || !endDate || !schedule.start_time || !schedule.recurrence_days.length) return null;
  const [year, month, day] = startDate.split("-").map(Number);
  const start = Date.UTC(year, month - 1, day);
  const endParts = endDate.split("-").map(Number);
  const end = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  for (let offset = 0; offset <= Math.min(370, (end - start) / 86_400_000); offset += 1) {
    const dayDate = new Date(start + offset * 86_400_000);
    if (!schedule.recurrence_days.includes(dayDate.getUTCDay())) continue;
    const date = `${dayDate.getUTCFullYear()}-${String(dayDate.getUTCMonth() + 1).padStart(2, "0")}-${String(dayDate.getUTCDate()).padStart(2, "0")}`;
    return parseBengaluruDateTime(date, schedule.start_time);
  }
  return null;
}

export function firstScheduledStart(schedules: ScheduleLike[]): Date | null {
  const starts = schedules.flatMap((schedule) => {
    if (schedule.kind === "SPECIFIC" && schedule.start_at) {
      return [schedule.start_at instanceof Date ? schedule.start_at : new Date(schedule.start_at)];
    }
    if (schedule.kind === "RECURRING") {
      const start = firstRecurringStart(schedule);
      return start ? [start] : [];
    }
    return [];
  });
  return starts.sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

export function canWithdrawApplication(status: ApplicationStatus, schedules: ScheduleLike[], now: Date): boolean {
  if (status === "APPLIED" || status === "SHORTLISTED") return true;
  if (status !== "SELECTED") return false;
  const firstStart = firstScheduledStart(schedules);
  return firstStart !== null && now < firstStart;
}

export function remainingPositions(workersNeeded: number, selectedCount: number): number {
  return Math.max(0, workersNeeded - selectedCount);
}
