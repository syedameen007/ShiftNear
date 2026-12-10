import { describe, expect, it } from "vitest";
import { requestEmailVerificationSchema, verifyEmailOtpSchema } from "@/lib/validations/auth";

describe("email verification validation", () => {
  it("accepts valid email addresses and normalizes case", () => {
    expect(requestEmailVerificationSchema.safeParse({ email: "worker@example.com", role: "worker" }).success).toBe(true);
    expect(requestEmailVerificationSchema.safeParse({ email: "employer@example.com", role: "employer" }).success).toBe(true);
    expect(requestEmailVerificationSchema.parse({ email: " Worker@Example.com ", role: "worker" }).email).toBe("worker@example.com");
  });

  it("rejects client-selected admin roles and malformed email addresses", () => {
    expect(requestEmailVerificationSchema.safeParse({ email: "worker@example.com", role: "admin" }).success).toBe(false);
    expect(requestEmailVerificationSchema.safeParse({ email: "not-an-email", role: "worker" }).success).toBe(false);
  });

  it("requires exactly six digits for email OTP verification", () => {
    expect(verifyEmailOtpSchema.safeParse({ email: "worker@example.com", token: "123456" }).success).toBe(true);
    expect(verifyEmailOtpSchema.safeParse({ email: "worker@example.com", token: "12345" }).success).toBe(false);
    expect(verifyEmailOtpSchema.safeParse({ email: "worker@example.com", token: "12345x" }).success).toBe(false);
  });
});
