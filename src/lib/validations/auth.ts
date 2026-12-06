import { z } from "zod";

export const accountRoleSchema = z.enum(["worker", "employer"]);

export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Enter a phone number with country code, such as +919876543210."));

export const requestOtpSchema = z.object({
  phone: phoneSchema,
  role: accountRoleSchema,
});

export const verifyOtpSchema = z.object({
  phone: phoneSchema,
  token: z.string().trim().regex(/^\d{6}$/, "Enter the six-digit code."),
});
