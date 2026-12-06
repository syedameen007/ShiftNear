import { describe, expect, it } from "vitest";
import { availabilitySchema, doTimeWindowsOverlap, hasAssignmentConflict } from "@/lib/availability/rules";

describe("worker availability rules", () => {
  it("validates recurring availability window", () => {
    const parsed = availabilitySchema.safeParse({
      kind: "RECURRING",
      dayOfWeek: 6,
      startTime: "09:00",
      endTime: "17:00",
      isAvailable: true,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects end time before start time", () => {
    const parsed = availabilitySchema.safeParse({
      kind: "DATE",
      date: "2026-12-15",
      startTime: "18:00",
      endTime: "09:00",
      isAvailable: true,
    });
    expect(parsed.success).toBe(false);
  });

  it("detects overlapping time windows", () => {
    expect(doTimeWindowsOverlap("09:00", "13:00", "12:00", "16:00")).toBe(true);
    expect(doTimeWindowsOverlap("09:00", "12:00", "12:00", "16:00")).toBe(false);
  });

  it("detects conflict when marking unavailable during a confirmed shift in IST", () => {
    // 2026-12-12 09:00 to 13:00 IST
    const shiftStart = new Date("2026-12-12T09:00:00+05:30");
    const shiftEnd = new Date("2026-12-12T13:00:00+05:30");
    const conflict = hasAssignmentConflict(
      {
        kind: "DATE",
        date: "2026-12-12",
        startTime: "10:00",
        endTime: "14:00",
        isAvailable: false,
      },
      [{ startAt: shiftStart, endAt: shiftEnd }],
    );
    expect(conflict).toBe(true);
  });
});
