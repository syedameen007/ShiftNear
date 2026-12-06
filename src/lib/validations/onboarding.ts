import { z } from "zod";

const name = z.string().trim().min(2).max(80);
const locality = z.string().trim().min(2).max(80);

export const workerOnboardingSchema = z.object({
  role: z.literal("worker"),
  fullName: name,
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  locality,
  skills: z.array(z.string().trim().min(1).max(40)).max(12),
});

export const employerOnboardingSchema = z.object({
  role: z.literal("employer"),
  fullName: name,
  businessName: z.string().trim().min(2).max(120),
  businessCategory: z.string().trim().min(2).max(80),
  businessAddress: z.string().trim().min(5).max(240),
  locality,
});

export function calculateAge(dateOfBirth: string, asOf = new Date()) {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const birthDate = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isFinite(birthDate.getTime()) ||
    birthDate.getUTCFullYear() !== year ||
    birthDate.getUTCMonth() !== month - 1 ||
    birthDate.getUTCDate() !== day
  ) {
    return -1;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(asOf);
  const today = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  const todayYear = today.year ?? 0;
  const todayMonth = today.month ?? 0;
  const todayDay = today.day ?? 0;
  let age = todayYear - year;
  const birthdayHasPassed =
    todayMonth > month ||
    (todayMonth === month && todayDay >= day);
  if (!birthdayHasPassed) age -= 1;
  return age;
}
