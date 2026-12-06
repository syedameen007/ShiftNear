import { describe, expect, it } from "vitest";
import { computeOverallRating, isEligibleForReview } from "@/lib/reviews/rules";

describe("verified assignment reviews", () => {
  it("allows reviews only on COMPLETED assignments", () => {
    expect(isEligibleForReview("COMPLETED")).toBe(true);
    expect(isEligibleForReview("CONFIRMED")).toBe(false);
    expect(isEligibleForReview("CANCELLED")).toBe(false);
    expect(isEligibleForReview("NO_SHOW")).toBe(false);
  });

  it("computes overall average across four criteria", () => {
    expect(
      computeOverallRating({ punctuality: 5, communication: 4, conduct: 5, completion: 4 }),
    ).toBe(4.5);
  });
});
