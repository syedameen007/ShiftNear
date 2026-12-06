# ShiftNear

**Find work nearby. Work on your schedule.**

ShiftNear is a hyperlocal employment marketplace launching in Bengaluru (Whitefield, Marathahalli, and Brookefield), connecting local businesses with workers for one-day, temporary, weekend, part-time, urgent, and full-time roles.

## Stack

- **Frontend:** Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4, Lucide icons, Plus Jakarta Sans
- **Database:** MongoDB Atlas (official `mongodb` Node.js driver, `2dsphere` geospatial index, transactional selection & counters)
- **Authentication:** Supabase Auth (Phone OTP + cookie-based SSR sessions)
- **Testing:** Vitest, ESLint, TypeScript (`tsc --noEmit`), Playwright E2E

MongoDB credentials remain strictly server-side (`MONGODB_URI` is never exposed to browser code).

## Core Features

- **Marketplace & Search:** 12 seeded categories, locality/radius/`2dsphere` nearest search, pay/schedule/benefits/verified filters, saved vacancies, and Google Maps links.
- **Vacancy Lifecycle & Reminders:** Draft, Active, Paused, Filled, Expired, Cancelled, Under Review; Day 3 & Day 6 confirmation reminders with idempotent Day 7+ auto-pause (`/api/v1/cron/vacancy-reminders` & `/api/v1/cron/expire-vacancies`).
- **Applications & Atomic Selection:** One-tap apply with privacy-safe worker snapshots (no phone or DOB exposed), transactional worker selection + capacity counters, and pre-shift withdrawal reopening.
- **Availability & Explainable Matching:** Worker recurring/date availability calendar with confirmed-shift conflict detection and automated explainable job match alerts.
- **Private In-App Messaging & Notifications:** Job-scoped threads, read receipts, unread badges, block/report controls, and per-category notification preferences.
- **Trust, Attendance, Payments & Reviews:** Business verification submission + admin approval workflow, shift confirmation/check-in/completion/no-show audit trail, direct Cash/UPI/Bank payment records + worker receipt confirmation + HMAC webhook stub, verified post-completion reviews, and reliability scores.
- **Admin Governance Console:** `/admin` protected server-side for `role === "admin"`, covering business verifications, job moderation, user suspension, reports/disputes, categories, reminder/audit logs, and platform settings.
- **PWA & Security:** `manifest.json`, security headers, rate limiting, plain-text sanitization, and DPDP-conscious account deletion.

## Setup

Requirements: Node.js 22+ (recommended; also compatible with Node 20 for local dev), npm, a MongoDB Atlas database user, and a Supabase project with Phone authentication enabled.

1. Copy `.env.example` to `.env.local`:

   ```powershell
   Copy-Item .env.example .env.local
   ```

2. Configure environment variables in `.env.local`:
   - `MONGODB_URI`: MongoDB Atlas connection string (`Connect → Drivers`)
   - `MONGODB_DB_NAME`: `shiftnear`
   - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase Auth Phone OTP credentials
   - `CRON_SECRET`: Shared secret for scheduled reminder/expiry cron calls
   - Optional integrations: `GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `FCM_*`, `PAYMENT_WEBHOOK_SECRET`
3. Install dependencies and start the app:

   ```powershell
   npm install
   npm run dev
   ```

Check MongoDB Atlas connectivity:

```powershell
npm run db:check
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
  lib/mongodb/       Atlas client, indexes, seed data, and document models
  lib/supabase/      Auth-only SSR/route clients and session proxy
  types/             Shared TypeScript domain types
tests/e2e/           Playwright end-to-end tests
supabase/            Historical PostgreSQL artifacts (not used by the MongoDB-backed app)
```
