-- Milestone 3+: Complete Supabase schema replacing MongoDB collections
-- Adds missing columns to Milestone 1 & 2 tables and creates all operational,
-- messaging, notification, payment, review, moderation, and platform tables.

-- ---------------------------------------------------------------------------
-- 1. Extend Milestone 1 & 2 tables
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspended_reason text,
  add column if not exists deleted_at timestamptz;

alter table public.worker_profiles
  add column if not exists preferred_categories text[] not null default '{}',
  add column if not exists experience_years numeric(4, 1),
  add column if not exists languages text[] not null default '{}',
  add column if not exists reliability jsonb not null default '{
    "completed_assignments": 0,
    "no_shows": 0,
    "cancellations": 0,
    "disputes": 0,
    "average_rating": null,
    "review_count": 0,
    "score": 100
  }'::jsonb;

alter table public.businesses
  add column if not exists description text,
  add column if not exists safe_meeting_point text,
  add column if not exists verification_status public.employer_verification_status not null default 'UNVERIFIED',
  add column if not exists verification_notes text,
  add column if not exists verified_at timestamptz;

create index if not exists businesses_verification_status_idx
  on public.businesses (verification_status, updated_at desc);

alter table public.jobs
  add column if not exists applications_count integer not null default 0,
  add column if not exists workers_selected_count integer not null default 0,
  add column if not exists capacity_filled_at timestamptz,
  add column if not exists reminder_cycle_started_at timestamptz,
  add column if not exists reminder_stage smallint not null default 0;

-- ---------------------------------------------------------------------------
-- 2. Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.application_status as enum (
    'APPLIED', 'VIEWED', 'SHORTLISTED', 'SELECTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.assignment_status as enum (
    'SELECTED', 'WITHDRAWN', 'OFFERED', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'DISPUTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum (
    'CASH', 'UPI', 'BANK_TRANSFER', 'OTHER'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum (
    'NOT_STARTED', 'PENDING', 'PAID', 'SETTLEMENT_PENDING', 'SETTLED', 'FAILED', 'REFUNDED', 'DISPUTED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum (
    'MATCHING_JOB',
    'APPLICATION_SUBMITTED',
    'APPLICATION_VIEWED',
    'APPLICATION_SHORTLISTED',
    'APPLICATION_SELECTED',
    'APPLICATION_REJECTED',
    'APPLICATION_WITHDRAWN',
    'SHIFT_REMINDER',
    'EMPLOYER_MESSAGE',
    'WORKER_MESSAGE',
    'VACANCY_REMINDER',
    'VACANCY_AUTO_PAUSED',
    'AVAILABILITY_CONFIRMED',
    'WORKER_CHECKED_IN',
    'WORK_COMPLETED',
    'PAYMENT_UPDATED',
    'VERIFICATION_UPDATED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_target_type as enum (
    'JOB', 'USER', 'MESSAGE', 'PAYMENT'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum (
    'OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'
  );
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 3. Business verifications
-- ---------------------------------------------------------------------------
create table if not exists public.business_verifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  owner_id uuid not null references public.employer_profiles (id) on delete cascade,
  status public.employer_verification_status not null default 'PENDING',
  registration_type text not null,
  registration_number text,
  representative_name text not null,
  document_reference text,
  notes text,
  admin_notes text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists business_verifications_business_idx
  on public.business_verifications (business_id, created_at desc);
create index if not exists business_verifications_status_idx
  on public.business_verifications (status, submitted_at desc);

create trigger business_verifications_set_updated_at
before update on public.business_verifications
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Applications & Application Events
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  business_name_snapshot text not null,
  status public.application_status not null default 'APPLIED',
  worker_snapshot jsonb not null default '{}'::jsonb,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  viewed_at timestamptz,
  shortlisted_at timestamptz,
  selected_at timestamptz,
  rejected_at timestamptz,
  withdrawn_at timestamptz,
  constraint applications_job_worker_unique unique (job_id, worker_id)
);

create index if not exists applications_worker_applied_idx
  on public.applications (worker_id, applied_at desc);
create index if not exists applications_job_status_idx
  on public.applications (job_id, status, applied_at asc);

create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

create table if not exists public.application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  actor_id text not null,
  actor_role public.user_role not null,
  from_status text,
  to_status text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists application_events_app_idx
  on public.application_events (application_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 5. Assignments, Assignment Events & Attendance
-- ---------------------------------------------------------------------------
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  application_id uuid not null unique references public.applications (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  job_title_snapshot text,
  business_name_snapshot text,
  worker_name_snapshot text,
  locality_snapshot text,
  agreed_pay_amount numeric(12, 2),
  payment_unit public.payment_unit,
  is_negotiable boolean not null default false,
  status public.assignment_status not null default 'SELECTED',
  worker_confirmed_at timestamptz,
  checked_in_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  no_show_at timestamptz,
  selected_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignments_job_worker_unique unique (job_id, worker_id)
);

create index if not exists assignments_worker_selected_idx
  on public.assignments (worker_id, selected_at desc);
create index if not exists assignments_employer_status_idx
  on public.assignments (employer_id, status, selected_at desc);

create trigger assignments_set_updated_at
before update on public.assignments
for each row execute function public.set_updated_at();

create table if not exists public.assignment_events (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  actor_id text not null,
  actor_role public.user_role not null,
  event_type text not null,
  from_status text,
  to_status text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists assignment_events_assignment_idx
  on public.assignment_events (assignment_id, created_at asc);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.assignments (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  status text not null check (status in ('CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'CANCELLED')),
  check_in_at timestamptz,
  check_out_at timestamptz,
  recorded_by uuid not null references public.profiles (id) on delete restrict,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger attendance_records_set_updated_at
before update on public.attendance_records
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Worker Availability
-- ---------------------------------------------------------------------------
create table if not exists public.worker_availability (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  kind text not null check (kind in ('DATE', 'RECURRING')),
  date text,
  day_of_week smallint check (day_of_week is null or day_of_week between 0 and 6),
  start_time text not null,
  end_time text not null,
  is_available boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists worker_availability_worker_idx
  on public.worker_availability (worker_id, kind, date);

create trigger worker_availability_set_updated_at
before update on public.worker_availability
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Conversations & Messages
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  application_id uuid references public.applications (id) on delete set null,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  job_title_snapshot text not null,
  business_name_snapshot text not null,
  worker_name_snapshot text not null,
  last_message_preview text,
  last_message_at timestamptz,
  worker_unread_count integer not null default 0,
  employer_unread_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_job_worker_employer_unique unique (job_id, worker_id, employer_id)
);

create index if not exists conversations_worker_updated_idx
  on public.conversations (worker_id, updated_at desc);
create index if not exists conversations_employer_updated_idx
  on public.conversations (employer_id, updated_at desc);

create trigger conversations_set_updated_at
before update on public.conversations
for each row execute function public.set_updated_at();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_role public.user_role not null,
  body text not null,
  attachment_name text,
  read_by uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 8. Notifications, Preferences & Reminder Logs
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text not null,
  action_url text,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz,
  dedupe_key text,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create unique index if not exists notifications_user_dedupe_unique
  on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  job_matches boolean not null default true,
  application_updates boolean not null default true,
  messages boolean not null default true,
  shift_reminders boolean not null default true,
  vacancy_reminders boolean not null default true,
  payments_and_reviews boolean not null default true,
  push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row execute function public.set_updated_at();

create table if not exists public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  reminder_type text not null check (reminder_type in ('DAY_3', 'DAY_6', 'AUTO_PAUSE', 'EXPIRED')),
  cycle_key text not null,
  status text not null check (status in ('SENT', 'PAUSED', 'EXPIRED', 'FAILED')),
  error_message text,
  created_at timestamptz not null default now(),
  constraint reminder_logs_job_type_cycle_unique unique (job_id, reminder_type, cycle_key)
);

-- ---------------------------------------------------------------------------
-- 9. Payments, Payment Events & Reviews
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.assignments (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  worker_id uuid not null references public.worker_profiles (id) on delete cascade,
  employer_id uuid not null references public.employer_profiles (id) on delete cascade,
  amount_due numeric(12, 2) not null default 0,
  amount_paid numeric(12, 2) not null default 0,
  payment_method public.payment_method not null default 'CASH',
  status public.payment_status not null default 'NOT_STARTED',
  reference_note text,
  paid_at timestamptz,
  worker_confirmed_at timestamptz,
  dispute_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_worker_created_idx
  on public.payments (worker_id, created_at desc);
create index if not exists payments_employer_created_idx
  on public.payments (employer_id, created_at desc);

create trigger payments_set_updated_at
before update on public.payments
for each row execute function public.set_updated_at();

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  actor_id text not null,
  actor_role text not null,
  event_type text not null,
  from_status public.payment_status,
  to_status public.payment_status not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists payment_events_payment_idx
  on public.payment_events (payment_id, created_at asc);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_role text not null check (reviewer_role in ('worker', 'employer')),
  reviewee_id uuid not null references public.profiles (id) on delete cascade,
  punctuality smallint not null check (punctuality between 1 and 5),
  communication smallint not null check (communication between 1 and 5),
  conduct smallint not null check (conduct between 1 and 5),
  completion smallint not null check (completion between 1 and 5),
  overall numeric(3, 2) not null,
  comment text,
  created_at timestamptz not null default now(),
  constraint reviews_assignment_reviewer_unique unique (assignment_id, reviewer_id)
);

create index if not exists reviews_reviewee_created_idx
  on public.reviews (reviewee_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 10. Moderation, Admin, Audit, Settings & Pending Registrations
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target_type not null,
  target_id text not null,
  reason text not null,
  details text,
  status public.report_status not null default 'OPEN',
  resolution_notes text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reports_status_created_idx
  on public.reports (status, created_at desc);

create trigger reports_set_updated_at
before update on public.reports
for each row execute function public.set_updated_at();

create table if not exists public.blocked_users (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  constraint blocked_users_pair_unique unique (blocker_id, blocked_id)
);

create table if not exists public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles (id) on delete cascade,
  action_type text not null,
  target_type text not null,
  target_id text not null,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_actions_created_idx
  on public.admin_actions (created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id text not null,
  actor_role text not null,
  action text not null,
  resource_type text not null,
  resource_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx
  on public.audit_logs (created_at desc);

create table if not exists public.platform_settings (
  id text primary key default 'default',
  launch_areas text[] not null default array[
    'Indiranagar', 'Koramangala', 'HSR Layout', 'Whitefield',
    'Jayanagar', 'Malleshwaram', 'Marathahalli', 'Electronic City',
    'BTM Layout', 'Hebbal', 'Yelahanka', 'JP Nagar'
  ],
  auto_pause_day_1 smallint not null default 3,
  auto_pause_day_2 smallint not null default 6,
  auto_pause_cutoff_days smallint not null default 7,
  require_verified_to_publish boolean not null default false,
  enable_mediated_payments boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id)
values ('default')
on conflict (id) do nothing;

create trigger platform_settings_set_updated_at
before update on public.platform_settings
for each row execute function public.set_updated_at();

create table if not exists public.pending_registrations (
  phone text primary key,
  role text not null check (role in ('worker', 'employer')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists pending_registrations_expires_idx
  on public.pending_registrations (expires_at);

-- ---------------------------------------------------------------------------
-- 11. Row Level Security & Grants
-- ---------------------------------------------------------------------------
alter table public.business_verifications enable row level security;
alter table public.applications enable row level security;
alter table public.application_events enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_events enable row level security;
alter table public.attendance_records enable row level security;
alter table public.worker_availability enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.reminder_logs enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.blocked_users enable row level security;
alter table public.admin_actions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.platform_settings enable row level security;
alter table public.pending_registrations enable row level security;

revoke all on table
  public.business_verifications,
  public.applications,
  public.application_events,
  public.assignments,
  public.assignment_events,
  public.attendance_records,
  public.worker_availability,
  public.conversations,
  public.messages,
  public.notifications,
  public.notification_preferences,
  public.reminder_logs,
  public.payments,
  public.payment_events,
  public.reviews,
  public.reports,
  public.blocked_users,
  public.admin_actions,
  public.audit_logs,
  public.platform_settings,
  public.pending_registrations
from anon, authenticated;

grant select on table
  public.business_verifications,
  public.applications,
  public.application_events,
  public.assignments,
  public.assignment_events,
  public.attendance_records,
  public.worker_availability,
  public.conversations,
  public.messages,
  public.notifications,
  public.notification_preferences,
  public.payments,
  public.payment_events,
  public.reviews,
  public.reports,
  public.blocked_users,
  public.platform_settings
to authenticated;

grant select on table public.platform_settings to anon;

-- Business verifications
create policy "business_verifications_read_owner_or_admin"
on public.business_verifications for select to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));

-- Applications
create policy "applications_read_participant_or_admin"
on public.applications for select to authenticated
using (
  worker_id = (select auth.uid())
  or employer_id = (select auth.uid())
  or (select public.is_admin())
);

-- Application events
create policy "application_events_read_participant_or_admin"
on public.application_events for select to authenticated
using (
  exists (
    select 1 from public.applications as a
    where a.id = application_events.application_id
      and (a.worker_id = (select auth.uid()) or a.employer_id = (select auth.uid()))
  ) or (select public.is_admin())
);

-- Assignments
create policy "assignments_read_participant_or_admin"
on public.assignments for select to authenticated
using (
  worker_id = (select auth.uid())
  or employer_id = (select auth.uid())
  or (select public.is_admin())
);

-- Assignment events
create policy "assignment_events_read_participant_or_admin"
on public.assignment_events for select to authenticated
using (
  exists (
    select 1 from public.assignments as a
    where a.id = assignment_events.assignment_id
      and (a.worker_id = (select auth.uid()) or a.employer_id = (select auth.uid()))
  ) or (select public.is_admin())
);

-- Attendance records
create policy "attendance_records_read_participant_or_admin"
on public.attendance_records for select to authenticated
using (
  worker_id = (select auth.uid())
  or employer_id = (select auth.uid())
  or (select public.is_admin())
);

-- Worker availability
create policy "worker_availability_read_own_or_admin"
on public.worker_availability for select to authenticated
using (worker_id = (select auth.uid()) or (select public.is_admin()));

-- Conversations
create policy "conversations_read_participant_or_admin"
on public.conversations for select to authenticated
using (
  worker_id = (select auth.uid())
  or employer_id = (select auth.uid())
  or (select public.is_admin())
);

-- Messages
create policy "messages_read_participant_or_admin"
on public.messages for select to authenticated
using (
  exists (
    select 1 from public.conversations as c
    where c.id = messages.conversation_id
      and (c.worker_id = (select auth.uid()) or c.employer_id = (select auth.uid()))
  ) or (select public.is_admin())
);

-- Notifications
create policy "notifications_read_own"
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

-- Notification preferences
create policy "notification_preferences_read_own"
on public.notification_preferences for select to authenticated
using (user_id = (select auth.uid()));

-- Reminder logs (admin only)
create policy "reminder_logs_read_admin"
on public.reminder_logs for select to authenticated
using ((select public.is_admin()));

-- Payments
create policy "payments_read_participant_or_admin"
on public.payments for select to authenticated
using (
  worker_id = (select auth.uid())
  or employer_id = (select auth.uid())
  or (select public.is_admin())
);

-- Payment events
create policy "payment_events_read_participant_or_admin"
on public.payment_events for select to authenticated
using (
  exists (
    select 1 from public.payments as p
    where p.id = payment_events.payment_id
      and (p.worker_id = (select auth.uid()) or p.employer_id = (select auth.uid()))
  ) or (select public.is_admin())
);

-- Reviews
create policy "reviews_read_authenticated"
on public.reviews for select to authenticated
using (true);

-- Reports
create policy "reports_read_reporter_or_admin"
on public.reports for select to authenticated
using (reporter_id = (select auth.uid()) or (select public.is_admin()));

-- Blocked users
create policy "blocked_users_read_own"
on public.blocked_users for select to authenticated
using (blocker_id = (select auth.uid()));

-- Admin actions & audit logs (admin only)
create policy "admin_actions_read_admin"
on public.admin_actions for select to authenticated
using ((select public.is_admin()));

create policy "audit_logs_read_admin"
on public.audit_logs for select to authenticated
using ((select public.is_admin()));

-- Platform settings (publicly readable)
create policy "platform_settings_read_public"
on public.platform_settings for select to anon, authenticated
using (true);
