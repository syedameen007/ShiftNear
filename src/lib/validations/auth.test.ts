import { describe, expect, it } from "vitest";
import { requestOtpSchema, verifyOtpSchema } from "@/lib/validations/auth";

describe("phone OTP validation", () => {
  it("accepts an E.164 number and a supported signup role", () => {
    expect(requestOtpSchema.safeParse({ phone: "+919876543210", role: "worker" }).success).toBe(true);
    expect(requestOtpSchema.safeParse({ phone: "+919876543210", role: "employer" }).success).toBe(true);
    expect(requestOtpSchema.parse({ phone: "+91 98765-43210", role: "worker" }).phone).toBe("+919876543210");
  });

  it("rejects client-selected admin roles and malformed numbers", () => {
    expect(requestOtpSchema.safeParse({ phone: "+919876543210", role: "admin" }).success).toBe(false);
    expect(requestOtpSchema.safeParse({ phone: "9876543210", role: "worker" }).success).toBe(false);
  });

  it("requires exactly six digits for OTP verification", () => {
    expect(verifyOtpSchema.safeParse({ phone: "+919876543210", token: "123456" }).success).toBe(true);
    expect(verifyOtpSchema.safeParse({ phone: "+919876543210", token: "12345" }).success).toBe(false);
    expect(verifyOtpSchema.safeParse({ phone: "+919876543210", token: "12345x" }).success).toBe(false);
  });
});
