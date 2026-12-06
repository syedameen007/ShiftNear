import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { jobPayloadSchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";
import type { MongoJobRequirements, MongoJobSchedule } from "@/lib/mongodb/models";

export type JobInput = z.infer<typeof jobPayloadSchema>;

export function buildScheduleDocuments(jobId: string, schedules: JobInput["schedules"], now = new Date()): MongoJobSchedule[] {
  return schedules.map((schedule) => {
    const common = { id: randomUUID(), job_id: jobId, kind: schedule.kind, break_duration_minutes: schedule.breakMinutes, timezone: "Asia/Kolkata", created_at: now };
    if (schedule.kind === "SPECIFIC") {
      const endDate = new Date(`${schedule.workDate}T00:00:00.000Z`);
      endDate.setUTCDate(endDate.getUTCDate() + schedule.endDayOffset);
      return {
        ...common,
        work_date: schedule.workDate,
        start_at: new Date(toUtcFromBengaluruLocal(`${schedule.workDate}T${schedule.startTime}`)),
        end_at: new Date(toUtcFromBengaluruLocal(`${endDate.toISOString().slice(0, 10)}T${schedule.endTime}`)),
        start_time: null, end_time: null, ends_next_day: false,
        recurrence_start_date: null, recurrence_until: null, recurrence_days: [],
      };
    }
    if (schedule.kind === "RECURRING") {
      return {
        ...common, work_date: null, start_at: null, end_at: null,
        start_time: schedule.startTime, end_time: schedule.endTime,
        ends_next_day: schedule.endTime < schedule.startTime,
        recurrence_start_date: schedule.recurrenceStartDate,
        recurrence_until: schedule.recurrenceUntil,
        recurrence_days: schedule.recurrenceDays,
      };
    }
    return {
      ...common, work_date: null, start_at: null, end_at: null,
      start_time: null, end_time: null, ends_next_day: false,
      recurrence_start_date: null, recurrence_until: null, recurrence_days: [],
    };
  });
}

export function buildRequirementsDocument(jobId: string, input: JobInput["requirements"], now = new Date()): MongoJobRequirements {
  return {
    job_id: jobId,
    required_skills: input.requiredSkills,
    minimum_experience_years: input.minimumExperienceYears,
    language_requirements: input.languageRequirements,
    age_minimum: input.ageMinimum,
    additional_requirements: input.additionalRequirements,
    created_at: now,
    updated_at: now,
  };
}
