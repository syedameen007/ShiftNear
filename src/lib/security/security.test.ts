import { describe, expect, it } from "vitest";
import { isNotificationAllowedByPreferences } from "@/lib/notifications/service";
import { checkRateLimit, resetRateLimitsForTest } from "@/lib/security/rate-limit";
import { maskPhoneNumber, sanitizePlainText } from "@/lib/security/sanitize";

describe("security and notification preferences", () => {
  it("sanitizes angle brackets and control characters", () => {
    expect(sanitizePlainText("  Hello <script>alert(1)</script> \u0000 ")).toBe("Hello scriptalert(1)/script");
  });

  it("masks phone numbers safely", () => {
    expect(maskPhoneNumber("+919876543210")).toBe("+91••••10");
  });

  it("enforces rate limiting per key", () => {
    resetRateLimitsForTest();
    expect(checkRateLimit("user:1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("user:1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("user:1", 2, 60_000).allowed).toBe(false);
  });

  it("respects user notification preferences", () => {
    expect(
      isNotificationAllowedByPreferences("MATCHING_JOB", {
        job_matches: false,
        application_updates: true,
        messages: true,
        shift_reminders: true,
        vacancy_reminders: true,
        payments_and_reviews: true,
      }),
    ).toBe(false);
  });
});
