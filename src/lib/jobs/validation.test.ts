import { describe, expect, it } from "vitest";
import { canTransitionJobStatus, jobPayloadSchema, searchJobsQuerySchema, toUtcFromBengaluruLocal } from "@/lib/jobs/validation";

const validJob = {
  categoryId: "00000000-0000-4000-8000-000000000001",
  title: "Weekend café assistant",
  description: "Help prepare the café for weekend service and support customers at the counter.",
  jobType: "WEEKEND",
  workersNeeded: 2,
  address: "12 Main Road, Whitefield",
  locality: "Whitefield",
  latitude: null,
  longitude: null,
  payAmount: 800,
  paymentUnit: "PER_SHIFT",
  paymentFrequency: "AFTER_SHIFT",
  isNegotiable: false,
  hasFood: true,
  hasAccommodation: false,
  applicationDeadline: "2030-06-12T18:00",
  vacancyExpiresAt: "2030-06-13T20:00",
  schedules: [{ kind: "SPECIFIC", workDate: "2030-06-14", startTime: "18:00", endTime: "02:00", endDayOffset: 1, breakMinutes: 30 }],
  requirements: { requiredSkills: ["Customer service"], minimumExperienceYears: null, languageRequirements: ["Kannada"], ageMinimum: 18, additionalRequirements: null },
};

describe("Milestone 2 vacancy validation", () => {
  it("accepts a complete overnight shift and recurring schedule", () => {
    expect(jobPayloadSchema.safeParse(validJob).success).toBe(true);
    const recurring = {
      ...validJob,
      schedules: [{ kind: "RECURRING", startTime: "22:00", endTime: "06:00", recurrenceStartDate: "2030-06-14", recurrenceUntil: "2030-07-14", recurrenceDays: [5, 6], breakMinutes: 30 }],
    };
    expect(jobPayloadSchema.safeParse(recurring).success).toBe(true);
  });

  it("requires compensation to be disclosed or explicitly negotiable", () => {
    expect(jobPayloadSchema.safeParse({ ...validJob, payAmount: null }).success).toBe(false);
    expect(jobPayloadSchema.safeParse({ ...validJob, payAmount: null, isNegotiable: true, paymentUnit: "NEGOTIABLE" }).success).toBe(true);
  });

  it("rejects mismatched coordinates and invalid shift times", () => {
    expect(jobPayloadSchema.safeParse({ ...validJob, latitude: 12.9 }).success).toBe(false);
    expect(jobPayloadSchema.safeParse({ ...validJob, schedules: [{ kind: "SPECIFIC", workDate: "2030-06-14", startTime: "18:00", endTime: "02:00", endDayOffset: 0, breakMinutes: 30 }] }).success).toBe(false);
  });

  it("validates distance sorting and pay ranges", () => {
    expect(searchJobsQuerySchema.safeParse({ sort: "nearest" }).success).toBe(false);
    expect(searchJobsQuerySchema.safeParse({ minPay: "900", maxPay: "400" }).success).toBe(false);
    expect(searchJobsQuerySchema.safeParse({ latitude: "12.97", longitude: "77.75", radiusKm: "20", sort: "nearest" }).success).toBe(true);
  });

  it("maps Bengaluru wall time to UTC and restricts status transitions", () => {
    expect(toUtcFromBengaluruLocal("2030-06-12T18:00")).toBe("2030-06-12T12:30:00.000Z");
    expect(canTransitionJobStatus("DRAFT", "publish")).toBe(true);
    expect(canTransitionJobStatus("FILLED", "publish")).toBe(false);
    expect(canTransitionJobStatus("PAUSED", "reactivate")).toBe(true);
  });
});
