import { describe, expect, it } from "vitest";
import { calculateAge, workerOnboardingSchema } from "@/lib/validations/onboarding";

describe("worker onboarding validation", () => {
  it("calculates age using the Bengaluru calendar date", () => {
    const beforeLocalBirthday = new Date("2026-12-05T19:00:00.000Z");
    expect(calculateAge("2008-12-06", beforeLocalBirthday)).toBe(18);
    expect(calculateAge("2008-12-07", beforeLocalBirthday)).toBe(17);
  });

  it("rejects impossible dates", () => {
    expect(calculateAge("2008-02-30", new Date("2026-12-06T00:00:00.000Z"))).toBe(-1);
  });

  it("accepts a valid worker profile and caps the listed skills", () => {
    const data = { role: "worker", fullName: "Asha Rao", dateOfBirth: "2000-07-21", locality: "Whitefield", skills: ["Cashier", "Packing"] };
    expect(workerOnboardingSchema.safeParse(data).success).toBe(true);
    expect(workerOnboardingSchema.safeParse({ ...data, skills: Array(13).fill("Skill") }).success).toBe(false);
  });
});
