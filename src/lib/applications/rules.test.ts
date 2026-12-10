import { describe, expect, it } from "vitest";
import { canWithdrawApplication, firstScheduledStart, makeWorkerApplicationSnapshot, nextApplicationStatus, remainingPositions } from "@/lib/applications/rules";
import type { JobSchedule, Profile, WorkerProfile } from "@/types/database";

type TestSchedule = Omit<JobSchedule, "start_at" | "end_at" | "created_at"> & {
  start_at: string | Date | null;
  end_at: string | Date | null;
  created_at: string | Date;
};

const profile: Profile & { full_name: string } = {
  id: "worker-1", phone: "+919999999999", role: "worker", full_name: "Asha Rao", avatar_url: null,
  onboarding_completed_at: "2030-01-01T00:00:00.000Z", created_at: "2030-01-01T00:00:00.000Z", updated_at: "2030-01-01T00:00:00.000Z",
};
const worker: WorkerProfile = {
  id: "worker-1", date_of_birth: "1990-01-01", bio: "Experienced café assistant", skills: ["Customer service"],
  preferred_localities: ["Whitefield"], created_at: "2030-01-01T00:00:00.000Z", updated_at: "2030-01-01T00:00:00.000Z",
};

describe("application workflow rules", () => {
  it("allows shortlist, selection and rejection only from open applicant states", () => {
    expect(nextApplicationStatus("APPLIED", "shortlist")).toBe("SHORTLISTED");
    expect(nextApplicationStatus("SHORTLISTED", "select")).toBe("SELECTED");
    expect(nextApplicationStatus("APPLIED", "reject")).toBe("REJECTED");
    expect(nextApplicationStatus("SELECTED", "reject")).toBeNull();
    expect(nextApplicationStatus("WITHDRAWN", "select")).toBeNull();
  });

  it("stores a privacy-safe profile snapshot without contact or birth details", () => {
    expect(makeWorkerApplicationSnapshot(profile, worker)).toEqual({
      full_name: "Asha Rao", avatar_url: null, bio: "Experienced café assistant", skills: ["Customer service"], preferred_localities: ["Whitefield"],
    });
  });

  it("resolves specific and recurring first shift starts in Bengaluru time", () => {
    const specific = { kind: "SPECIFIC", start_at: new Date("2030-06-14T12:30:00.000Z") } as TestSchedule;
    expect(firstScheduledStart([specific])?.toISOString()).toBe("2030-06-14T12:30:00.000Z");
    const recurring = {
      kind: "RECURRING", recurrence_start_date: "2030-06-14", recurrence_until: "2030-07-14", recurrence_days: [5, 6], start_time: "22:00",
    } as TestSchedule;
    expect(firstScheduledStart([recurring])?.toISOString()).toBe("2030-06-14T16:30:00.000Z");
  });

  it("only permits selected workers to withdraw before a known shift starts", () => {
    const schedule = { kind: "SPECIFIC", start_at: new Date("2030-06-14T12:30:00.000Z") } as TestSchedule;
    expect(canWithdrawApplication("SELECTED", [schedule], new Date("2030-06-14T12:29:00.000Z"))).toBe(true);
    expect(canWithdrawApplication("SELECTED", [schedule], new Date("2030-06-14T12:30:00.000Z"))).toBe(false);
    expect(canWithdrawApplication("SELECTED", [{ kind: "FLEXIBLE" } as TestSchedule], new Date("2030-01-01T00:00:00.000Z"))).toBe(false);
    expect(canWithdrawApplication("APPLIED", [], new Date())).toBe(true);
  });

  it("never shows negative positions", () => {
    expect(remainingPositions(3, 1)).toBe(2);
    expect(remainingPositions(2, 4)).toBe(0);
  });
});
