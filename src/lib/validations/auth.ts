import { z } from "zod";

export const accountRoleSchema = z.enum(["worker", "employer"]);

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.")
  .transform((value) => value.toLowerCase());

export const requestEmailVerificationSchema = z.object({
  email: emailSchema,
  role: accountRoleSchema,
});

export const verifyEmailOtpSchema = z.object({
  email: emailSchema,
  token: z.string().trim().regex(/^\d{6}$/, "Enter the six-digit code."),
});
