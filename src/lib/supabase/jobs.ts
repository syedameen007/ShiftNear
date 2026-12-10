import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { jobPayloadSchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import type { Job, JobRequirements, JobSchedule } from "@/types/database";

export type JobInput = z.infer<typeof jobPayloadSchema>;

export type JobWithDetails = Job & {
  schedules: JobSchedule[];
  requirements: JobRequirements | null;
};

export function buildScheduleRows(jobId: string, schedules: JobInput["schedules"], now = new Date()): Omit<JobSchedule, "created_at">[] {
  void now;
  return schedules.map((schedule) => {
    const common = {
      id: randomUUID(),
      job_id: jobId,
      kind: schedule.kind,
      break_duration_minutes: schedule.breakMinutes,
      timezone: "Asia/Kolkata",
    };
    if (schedule.kind === "SPECIFIC") {
      const endDate = new Date(`${schedule.workDate}T00:00:00.000Z`);
      endDate.setUTCDate(endDate.getUTCDate() + schedule.endDayOffset);
      return {
        ...common,
        work_date: schedule.workDate,
        start_at: toUtcFromBengaluruLocal(`${schedule.workDate}T${schedule.startTime}`),
        end_at: toUtcFromBengaluruLocal(`${endDate.toISOString().slice(0, 10)}T${schedule.endTime}`),
        start_time: null,
        end_time: null,
        ends_next_day: false,
        recurrence_start_date: null,
        recurrence_until: null,
        recurrence_days: [],
      };
    }
    if (schedule.kind === "RECURRING") {
      return {
        ...common,
        work_date: null,
        start_at: null,
        end_at: null,
        start_time: schedule.startTime,
        end_time: schedule.endTime,
        ends_next_day: schedule.endTime < schedule.startTime,
        recurrence_start_date: schedule.recurrenceStartDate,
        recurrence_until: schedule.recurrenceUntil,
        recurrence_days: schedule.recurrenceDays,
      };
    }
    return {
      ...common,
      work_date: null,
      start_at: null,
      end_at: null,
      start_time: null,
      end_time: null,
      ends_next_day: false,
      recurrence_start_date: null,
      recurrence_until: null,
      recurrence_days: [],
    };
  });
}

export function buildRequirementsRow(jobId: string, input: JobInput["requirements"]): Omit<JobRequirements, "created_at" | "updated_at"> {
  return {
    job_id: jobId,
    required_skills: input.requiredSkills,
    minimum_experience_years: input.minimumExperienceYears,
    language_requirements: input.languageRequirements,
    age_minimum: input.ageMinimum,
    additional_requirements: input.additionalRequirements,
  };
}

export async function attachJobDetails(db: SupabaseClient, jobs: Job[]): Promise<JobWithDetails[]> {
  if (jobs.length === 0) return [];
  const jobIds = jobs.map((j) => j.id);
  const [{ data: schedules }, { data: requirements }] = await Promise.all([
    db.from("job_schedules").select("*").in("job_id", jobIds),
    db.from("job_requirements").select("*").in("job_id", jobIds),
  ]);

  const scheduleMap = new Map<string, JobSchedule[]>();
  for (const s of (schedules ?? []) as JobSchedule[]) {
    const list = scheduleMap.get(s.job_id) ?? [];
    list.push(s);
    scheduleMap.set(s.job_id, list);
  }

  const reqMap = new Map<string, JobRequirements>();
  for (const r of (requirements ?? []) as JobRequirements[]) {
    reqMap.set(r.job_id, r);
  }

  return jobs.map((job) => ({
    ...job,
    schedules: scheduleMap.get(job.id) ?? [],
    requirements: reqMap.get(job.id) ?? null,
  }));
}

export function distanceKm(lat1: number, lon1: number, lat2: number | null, lon2: number | null): number | null {
  if (lat2 === null || lon2 === null) return null;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
