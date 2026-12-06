# ShiftNear engineering notes

## Product

ShiftNear connects workers and local businesses with nearby flexible work. The initial launch focuses on Whitefield, Marathahalli and Brookefield in Bengaluru. Workers must be at least 18. Registration and applications are free. The platform does not hold worker funds.

## Architecture

- Next.js App Router, React and strict TypeScript.
- MongoDB Atlas stores profiles, worker and employer details, businesses, job categories, vacancies, embedded schedule and requirement records, saved vacancies, applications with profile snapshots, and selected-worker assignments.
- The official MongoDB Node.js driver uses one cached client promise per server process. Database indexes are created when the database is first opened; the 12 launch categories are seeded idempotently.
- Supabase Auth provides phone OTP and cookie sessions only. Supabase Postgres is not used as the application database.
- `src/proxy.ts` refreshes auth cookies; it is not the authorization boundary. API routes verify the user with Supabase Auth, then authorize using the server-side MongoDB profile document.
- MongoDB role changes are not accepted from request bodies. A profile role is assigned once at initial account provisioning and stored in MongoDB.
- Job schedule rows are embedded within their vacancy document to keep schedule and requirement edits atomic. Time values use UTC dates for specific shifts and Asia/Kolkata for schedule display.
- GeoJSON points are indexed with `2dsphere` for radius and nearest search. Public listing data is returned only for active vacancies whose application deadline and expiry are still in the future.

## Data access and security

- Keep `MONGODB_URI` server-only. Never prefix it with `NEXT_PUBLIC_` or include it in browser responses, logs or error messages.
- Authenticate with Supabase Auth on the server. Use the verified auth user ID to query profiles and scope employer and saved-job operations.
- Workers can only read or remove their own saved records. Employer mutations include both the vacancy ID and authenticated owner ID in the database filter.
- Workers can only read and withdraw their own applications. Employers can only list and update applicants for vacancies they own. Application snapshots omit phone numbers and dates of birth.
- A unique `{ job_id, worker_id }` index prevents repeat applications. Unique assignment indexes protect selection invariants. Application counters, vacancy capacity, application status and assignment writes are updated in MongoDB transactions.
- Validate all request bodies and query parameters with Zod before database writes or searches.
- Use MongoDB unique indexes for business ownership, category slugs and worker/job saved pairs.
- Use MongoDB transactions for onboarding writes that update multiple related collections.
- Do not expose database connection credentials to browser code.

## Development

- Node.js 22 or later is required by the selected Supabase client and Node tooling.
- Required local settings are `MONGODB_URI`, `MONGODB_DB_NAME`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`.
- Atlas must allow connections from the development or server egress IP.
- Run `npm run db:check` to verify Atlas connectivity and database access.
- Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` for source checks.
- Files in `supabase/migrations` and `supabase/tests` are historical PostgreSQL work and are not used by the current app.

## Milestone progress

### Milestone 1 — Foundation

- [x] Next.js, TypeScript, Tailwind and shared UI foundation
- [x] Supabase phone OTP and cookie session handling
- [x] MongoDB profile provisioning after verified sign-in
- [x] Worker and employer onboarding persisted to MongoDB Atlas
- [x] Protected role-specific dashboard and sign-out
- [ ] Live phone OTP: requires configured Supabase Auth URL, key and SMS provider

### Milestone 2 — Marketplace

- [x] MongoDB collections, indexes and seeded job categories
- [x] Employer vacancy creation and editing with visible compensation, requirements, benefits and date validation
- [x] Specific, recurring and flexible schedules, including overnight shifts in Asia/Kolkata
- [x] Draft, publish, pause, reactivate, fill, cancel and expiry lifecycle
- [x] Search, pagination, text/category/type/pay/date/benefit/verification filters
- [x] Optional browser geolocation with Atlas `2dsphere` radius filtering and nearest sorting
- [x] Public vacancy details and worker-owned saved vacancies
- [x] Employer vacancy dashboard and lifecycle controls
- [x] Atlas connection verified; database indexes and 12 categories initialized
- [ ] Authenticated employer-to-worker flow: requires Supabase Auth credentials and a verified phone account

### Milestone 3 — Applications

- [x] One-tap worker application with a profile snapshot
- [x] Worker-owned application list and permitted withdrawal rules
- [x] Employer applicant management, shortlisting, selection and rejection
- [x] Unique worker/vacancy application index and private ownership checks
- [x] Transactional assignment creation and vacancy capacity counters
- [x] A capacity-filled vacancy reopens only after an eligible pre-shift withdrawal
- [ ] Live authenticated application workflow: requires Supabase Auth credentials and a verified phone account

Chat and notifications are Milestone 4. Attendance and payment records are later milestones.
