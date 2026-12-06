# ShiftNear

**Find work nearby. Work on your schedule.**

ShiftNear is a hyperlocal employment marketplace starting in Whitefield, Marathahalli and Brookefield in Bengaluru.

## Stack

- Next.js App Router, React, TypeScript and Tailwind CSS
- MongoDB Atlas for application data, using the official MongoDB Node.js driver
- Supabase Auth for phone OTP and cookie-based identity sessions only
- Vitest, ESLint and TypeScript checks

MongoDB access stays on the server. The browser never receives the Atlas URI or database credentials. Supabase Postgres is not used as the application database.

## Setup

Requirements: Node.js 22+, npm, a MongoDB Atlas database user and a Supabase project with Phone authentication enabled.

1. If you are setting up a fresh checkout, copy `.env.example` to `.env.local`.
2. Set `MONGODB_URI` to the Atlas connection string from **Connect → Drivers** and set `MONGODB_DB_NAME=shiftnear`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for phone OTP. Configure an SMS provider in Supabase.
4. Add the development machine or deployed server’s outbound IP address to the Atlas project’s network access list.
5. Start the app:

   ```powershell
   npm install
   npm run dev
   ```

The current workspace has the supplied Atlas URI stored in the git-ignored `.env.local`. Supabase Auth keys are still needed before phone sign-in can be used.

Check the database connection with:

```powershell
npx --yes --package=node@22 -c "npm run db:check"
```

On first application connection, ShiftNear creates its indexes and idempotently seeds the 12 launch job categories. It creates collections as records are written. No PostgreSQL migration or database push is required for the current app.

## Marketplace workflows

- Employers create and edit draft vacancies with role details, location, visible compensation or a negotiable label, benefits, requirements, dates, and specific, recurring or flexible schedules. Shift times use Asia/Kolkata and support overnight work.
- The employer dashboard supports publishing, pausing, reactivating, marking filled, cancelling and editing vacancies. It marks listings expired when their application deadline or closing time passes.
- Workers can search launch-area vacancies and filter by text, skills/languages, category, locality, work type, pay, start date, verification, urgent status, food and accommodation. MongoDB’s `2dsphere` index supports location radius and nearest search.
- Workers can view vacancy details and save or remove active vacancies. Saved vacancies are private to the worker and disappear from the active list when closed.
- Workers apply in one tap, track application decisions and withdraw before the first scheduled shift. Employers can review privacy-safe worker snapshots, shortlist, select or decline applicants, and see application and position counters.
- One application per worker and vacancy is enforced by a unique MongoDB index. Selection creates an assignment and updates the worker count in one transaction; reaching capacity closes the vacancy. A selected worker can withdraw before the first scheduled shift, and an automatically filled vacancy reopens only while its application and expiry dates remain valid.
- Phone numbers and dates of birth are excluded from applicant snapshots. Worker and employer application views are scoped to their own records. Chat, attendance and payment tracking remain future milestones.

## Verification

```powershell
npx --yes --package=node@22 -c "npm run lint"
npx --yes --package=node@22 -c "npm run typecheck"
npx --yes --package=node@22 -c "npm test"
npx --yes --package=node@22 -c "npm run build"
```

`supabase/migrations` and `supabase/tests` are retained as historical PostgreSQL artifacts from the earlier implementation. They are not used by the MongoDB-backed application and should not be applied to provision ShiftNear data.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Server-only Atlas connection string |
| `MONGODB_DB_NAME` | Atlas database name; defaults to `shiftnear` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Auth endpoint for OTP |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key for Auth |

`.env.local` is git-ignored. Never put `MONGODB_URI` or an Atlas password in a `NEXT_PUBLIC_` variable.

## Project structure

```text
src/
  app/                 Pages and versioned route handlers
  components/          Marketplace and UI components
  lib/mongodb/         Atlas client, indexes, seed data and document models
  lib/applications/    Application validation and assignment rules
  lib/supabase/        Auth-only SSR clients and session refresh
  types/               Product and document types
supabase/              Historical PostgreSQL files; not part of current setup
```
