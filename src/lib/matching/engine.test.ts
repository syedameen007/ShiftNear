import { describe, expect, it } from "vitest";
import { scoreWorkerForJob } from "@/lib/matching/engine";

describe("explainable job matching", () => {
  it("scores locality, category, skills, and availability with explanations", () => {
    const match = scoreWorkerForJob(
      {
        locality: "Whitefield",
        category_id: "cat-cafe",
        schedules: [],
        requirements: {
          job_id: "job-1",
          required_skills: ["Barista", "Cashier"],
          minimum_experience_years: null,
          language_requirements: [],
          age_minimum: 18,
          additional_requirements: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      },
      {
        id: "worker-1",
        preferred_localities: ["Whitefield"],
        preferred_categories: ["cat-cafe"],
        skills: ["barista", "inventory"],
      },
      [{ kind: "RECURRING", date: null, day_of_week: 6, is_available: true }],
    );

    expect(match.score).toBe(85);
    expect(match.reasons).toContain("Matches preferred area (Whitefield)");
    expect(match.reasons).toContain("Matches preferred job category");
    expect(match.reasons.some((r) => r.includes("barista"))).toBe(true);
  });
});
