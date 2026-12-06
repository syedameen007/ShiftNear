# ShiftNear Engineering Notes

## Product

ShiftNear connects workers (18+) and local businesses with nearby flexible work. Launch focus is Whitefield, Marathahalli, and Brookefield in Bengaluru. Registration and applications are free, and ShiftNear does not hold worker funds.

## Architecture

- Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS v4.
- MongoDB Atlas stores profiles, worker/employer profiles, businesses, verifications, job categories, vacancies, schedules, saved jobs, applications, assignments, attendance, payments, reviews, conversations, messages, notifications, availability, reports, blocks, reminder logs, audit logs, and platform settings.
- Supabase Auth provides phone OTP and cookie sessions only.
- `src/proxy.ts` refreshes auth cookies; API routes and server pages verify the user via Supabase Auth and authorize using the server-side MongoDB profile (`role`, `is_suspended`, `deleted_at`).
- Roles are never writable from client profile/onboarding payloads. Admin verification approval, moderation, and payment dispute settlement require `profile.role === "admin"`.

## Data Access & Security

- `MONGODB_URI`, `CRON_SECRET`, and `PAYMENT_WEBHOOK_SECRET` stay strictly server-only.
- Application snapshots omit worker phone numbers and dates of birth.
- Messaging requires an existing job/application relationship and checks `blocked_users`.
- Vacancy reminders (`/api/v1/cron/vacancy-reminders`) are idempotent via unique `{ job_id, reminder_type, cycle_key }` indexes in `reminder_logs`.
- Direct payment webhooks verify HMAC-SHA256 signatures via `timingSafeEqual` and are gated behind `PAYMENT_WEBHOOK_SECRET`.

## Milestone Status

- **Milestone 1 — Foundation:** Complete (Auth, OTP endpoints, profiles, onboarding, security & DPDP deletion)
- **Milestone 2 — Marketplace:** Complete (12 categories, vacancies, schedules, `2dsphere` search, filters, saved jobs)
- **Milestone 3 — Applications:** Complete (One-tap apply, snapshots, transactional selection & capacity counters, withdrawal reopening)
- **Milestone 4 — Automation & Communication:** Complete (3/6-day reminders, auto-pause, expiry, notifications & preferences, availability calendar, explainable matching, private messaging)
- **Milestone 5 — Trust & Payments:** Complete (Business verification, admin console, attendance & completion, direct payments & webhook verification, verified reviews & reliability scores)
- **Milestone 6 — Production Readiness:** Complete (PWA manifest & icons, security headers, rate limiting, UI redesign, mobile bottom navigation, Vitest + Playwright suite)
