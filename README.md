# ShiftNear

**Find work nearby. Work on your schedule.**

ShiftNear is a hyperlocal employment marketplace launching in Bengaluru (Whitefield, Marathahalli, and Brookefield), connecting local businesses with workers for one-day, temporary, weekend, part-time, urgent, and full-time roles.

## Stack

- **Frontend:** Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4, Lucide icons, Plus Jakarta Sans
- **Database:** Supabase Postgres (service-role operations stay server-side)
- **Authentication:** Supabase Auth (email verification links with optional email OTP + cookie-based SSR sessions)
- **Testing:** Vitest, ESLint, TypeScript (`tsc --noEmit`), Playwright E2E

The Supabase service-role key remains strictly server-side and is never exposed to browser code.

## Core Features

- **Marketplace & Search:** 12 seeded categories, locality/radius/PostGIS nearest search, pay/schedule/benefits/verified filters, saved vacancies, and Google Maps links.
- **Vacancy Lifecycle & Reminders:** Draft, Active, Paused, Filled, Expired, Cancelled, Under Review; Day 3 & Day 6 confirmation reminders with idempotent Day 7+ auto-pause (`/api/v1/cron/vacancy-reminders` & `/api/v1/cron/expire-vacancies`).
- **Applications & Atomic Selection:** One-tap apply with privacy-safe worker snapshots (no phone or DOB exposed), transactional worker selection + capacity counters, and pre-shift withdrawal reopening.
- **Availability & Explainable Matching:** Worker recurring/date availability calendar with confirmed-shift conflict detection and automated explainable job match alerts.
- **Private In-App Messaging & Notifications:** Job-scoped threads, read receipts, unread badges, block/report controls, and per-category notification preferences.
- **Trust, Attendance, Payments & Reviews:** Business verification submission + admin approval workflow, shift confirmation/check-in/completion/no-show audit trail, direct Cash/UPI/Bank payment records + worker receipt confirmation + HMAC webhook stub, verified post-completion reviews, and reliability scores.
- **Admin Governance Console:** `/admin` protected server-side for `role === "admin"`, covering business verifications, job moderation, user suspension, reports/disputes, categories, reminder/audit logs, and platform settings.
- **PWA & Security:** `manifest.json`, security headers, rate limiting, plain-text sanitization, and DPDP-conscious account deletion.

## Setup

Requirements: Node.js 22 or later, npm, and a Supabase project with the project migrations applied and Email authentication enabled.

1. Copy `.env.example` to `.env.local`:

   ```powershell
   Copy-Item .env.example .env.local
   ```

2. Configure the required Supabase environment variables in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
   - `CRON_SECRET` and `PAYMENT_WEBHOOK_SECRET` for the corresponding protected endpoints
   - Optional integrations: `GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, and `FCM_*`
   - Enable email confirmations and configure email delivery under Supabase Authentication settings. Add `http://127.0.0.1:3000/auth/callback` and `http://localhost:3000/auth/callback` to the redirect allow list for local development, plus your deployed callback URL. Supabase's default SMTP is limited to project team addresses; configure custom SMTP for general users.
   - Supabase sends a verification link by default. To support the six-digit fallback in the login form, include `{{ .Token }}` in both the Confirm signup and Magic link or OTP email templates.
3. Install dependencies and start the app:

   ```powershell
   npm install
   npm run dev
   ```

## Verification

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Project Structure

```text
public/              PWA manifest and icons
src/
  app/               App Router pages (worker, employer, admin, shared) and API v1 routes
  components/        UI design system, layout shell, and feature components
  lib/               Domain rules (assignments, availability, matching, payments, reviews, reminders, security)
  lib/supabase/      Supabase clients, data access, and session proxy
  types/             Shared TypeScript domain types
tests/e2e/           Playwright end-to-end tests
supabase/            Postgres migrations and database tests
```
