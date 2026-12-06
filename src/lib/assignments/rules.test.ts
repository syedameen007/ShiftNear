import { describe, expect, it } from "vitest";
import { computeReliabilityScore, nextAssignmentStatus } from "@/lib/assignments/rules";

describe("assignments and attendance state machine", () => {
  it("allows worker confirmation and employer completion lifecycle", () => {
    expect(nextAssignmentStatus("SELECTED", "confirm", "worker")).toBe("CONFIRMED");
    expect(nextAssignmentStatus("CONFIRMED", "check_in", "employer")).toBe("CHECKED_IN");
    expect(nextAssignmentStatus("CHECKED_IN", "complete", "employer")).toBe("COMPLETED");
  });

  it("blocks worker from marking assignment completed", () => {
    expect(nextAssignmentStatus("CHECKED_IN", "complete", "worker")).toBeNull();
  });

  it("penalizes no-shows and rewards completed assignments in reliability score", () => {
    const high = computeReliabilityScore({
      completedAssignments: 5,
      noShows: 0,
      cancellations: 0,
      disputes: 0,
      averageRating: 4.8,
    });
    const low = computeReliabilityScore({
      completedAssignments: 1,
      noShows: 2,
      cancellations: 1,
      disputes: 0,
      averageRating: 3.0,
    });
    expect(high.score).toBe(100);
    expect(low.score).toBeLessThan(70);
  });
});
