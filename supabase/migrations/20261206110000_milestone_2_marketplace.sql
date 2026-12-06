create extension if not exists postgis with schema extensions;

create type public.job_type as enum (
  'ONE_DAY', 'TEMPORARY', 'WEEKEND', 'PART_TIME', 'FULL_TIME', 'RECURRING', 'URGENT'
);

create type public.job_status as enum (
  'DRAFT', 'ACTIVE', 'FILLED', 'PAUSED', 'EXPIRED', 'CANCELLED', 'UNDER_REVIEW'
);

create type public.payment_unit as enum (
  'PER_HOUR', 'PER_SHIFT', 'PER_DAY', 'PER_WEEK', 'PER_MONTH', 'NEGOTIABLE'
);

create type public.payment_frequency as enum (
  'AFTER_SHIFT', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'NEGOTIABLE'
);

create type public.schedule_kind as enum ('SPECIFIC', 'RECURRING', 'FLEXIBLE');

create table public.job_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  icon text not null default 'briefcase',
  is_active boolean not null default true,
  display_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_categories_name_length check (char_length(name) between 2 and 80),
  constraint job_categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

insert into public.job_categories (name, slug, description, icon, display_order) values
  ('Restaurant and Hotel', 'restaurant-hotel', 'Front-of-house, kitchen and hotel shifts.', 'utensils', 1),
  ('Catering and Events', 'catering-events', 'Event service, setup and catering work.', 'party-popper', 2),
  ('Shamiyana and Weddings', 'shamiyana-weddings', 'Wedding tent, venue and celebration crews.', 'tent', 3),
  ('Retail and Supermarkets', 'retail-supermarkets', 'Shop floor, stocking and customer service roles.', 'store', 4),
  ('Warehouse and Logistics', 'warehouse-logistics', 'Sorting, loading and warehouse shifts.', 'warehouse', 5),
  ('Cleaning and Housekeeping', 'cleaning-housekeeping', 'Cleaning, housekeeping and facility roles.', 'sparkles', 6),
  ('Construction and General Labour', 'construction-labour', 'Skilled and general site work.', 'hard-hat', 7),
  ('Office Assistance', 'office-assistance', 'Reception, office and administrative support.', 'briefcase-business', 8),
  ('Delivery and Packing', 'delivery-packing', 'Packing, dispatch and local delivery support.', 'package-check', 9),
  ('Café and Bakery', 'cafe-bakery', 'Café counter, barista and bakery shifts.', 'coffee', 10),
  ('Sales and Customer Support', 'sales-customer-support', 'Sales, service desk and customer support.', 'messages-square', 11),
  ('Other Local Jobs', 'other-local-jobs', 'Other flexible work in your neighbourhood.', 'map-pin', 12);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.employer_profiles (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete restrict,
  business_name_snapshot text not null,
  employer_verified_snapshot boolean not null default false,
  category_id uuid not null references public.job_categories (id) on delete restrict,
  title text not null,
  description text not null,
  job_type public.job_type not null,
  status public.job_status not null default 'DRAFT',
  workers_needed smallint not null default 1,
  address text not null,
  locality text not null,
  city text not null default 'Bengaluru',
  latitude double precision,
  longitude double precision,
  location extensions.geography(point, 4326),
  pay_amount numeric(12, 2),
  payment_unit public.payment_unit not null,
  payment_frequency public.payment_frequency not null,
  is_negotiable boolean not null default false,
  has_food boolean not null default false,
  has_accommodation boolean not null default false,
  application_deadline timestamptz not null,
  vacancy_expires_at timestamptz not null,
  published_at timestamptz,
  last_confirmed_at timestamptz,
  search_document tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(locality, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobs_title_length check (char_length(title) between 3 and 100),
  constraint jobs_description_length check (char_length(description) between 20 and 5000),
  constraint jobs_business_name_length check (char_length(business_name_snapshot) between 2 and 120),
  constraint jobs_workers_needed_range check (workers_needed between 1 and 100),
  constraint jobs_address_length check (char_length(address) between 5 and 240),
  constraint jobs_locality_length check (char_length(locality) between 2 and 80),
  constraint jobs_city_length check (char_length(city) between 2 and 80),
  constraint jobs_coordinates_pair check ((latitude is null) = (longitude is null)),
  constraint jobs_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint jobs_longitude_range check (longitude is null or longitude between -180 and 180),
  constraint jobs_payment_valid check (
    (is_negotiable or (pay_amount is not null and pay_amount > 0))
    and (pay_amount is null or pay_amount > 0)
    and (payment_unit <> 'NEGOTIABLE' or is_negotiable)
  ),
  constraint jobs_deadlines_valid check (application_deadline < vacancy_expires_at),
  constraint jobs_active_has_publish_time check (status <> 'ACTIVE' or published_at is not null)
);

create index jobs_owner_created_at_idx on public.jobs (owner_id, created_at desc);
create index jobs_publication_idx on public.jobs (status, published_at desc, vacancy_expires_at);
create index jobs_category_type_idx on public.jobs (category_id, job_type, status);
create index jobs_locality_idx on public.jobs (lower(locality), status);
create index jobs_search_document_gin_idx on public.jobs using gin (search_document);
create index jobs_location_gist_idx on public.jobs using gist (location);

create table public.job_schedules (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind public.schedule_kind not null,
  work_date date,
  start_at timestamptz,
  end_at timestamptz,
  start_time time,
  end_time time,
  ends_next_day boolean not null default false,
  recurrence_start_date date,
  recurrence_until date,
  recurrence_days smallint[] not null default '{}',
  break_duration_minutes smallint not null default 0,
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  constraint job_schedules_break_range check (break_duration_minutes between 0 and 240),
  constraint job_schedules_timezone check (timezone = 'Asia/Kolkata'),
  constraint job_schedules_kind_fields check (
    (
      kind = 'SPECIFIC' and work_date is not null and start_at is not null and end_at is not null
      and end_at > start_at and end_at <= start_at + interval '24 hours'
      and start_time is null and end_time is null
      and recurrence_start_date is null and recurrence_until is null
      and cardinality(recurrence_days) = 0 and not ends_next_day
    ) or (
      kind = 'RECURRING' and work_date is null and start_at is null and end_at is null
      and start_time is not null and end_time is not null and start_time <> end_time
      and recurrence_start_date is not null and recurrence_until >= recurrence_start_date
      and cardinality(recurrence_days) between 1 and 7
      and recurrence_days <@ array[0,1,2,3,4,5,6]::smallint[]
    ) or (
      kind = 'FLEXIBLE' and work_date is null and start_at is null and end_at is null
      and start_time is null and end_time is null and not ends_next_day
      and recurrence_start_date is null and recurrence_until is null
      and cardinality(recurrence_days) = 0
    )
  )
);

create index job_schedules_job_date_idx on public.job_schedules (job_id, work_date, start_at);
create index job_schedules_recurring_dates_idx on public.job_schedules using gin (recurrence_days);

create table public.job_requirements (
  job_id uuid primary key references public.jobs (id) on delete cascade,
  required_skills text[] not null default '{}',
  minimum_experience_years numeric(4, 1),
  language_requirements text[] not null default '{}',
  age_minimum smallint,
  additional_requirements text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_requirements_skills_count check (cardinality(required_skills) <= 20),
  constraint job_requirements_languages_count check (cardinality(language_requirements) <= 10),
  constraint job_requirements_experience_range check (minimum_experience_years is null or minimum_experience_years between 0 and 60),
  constraint job_requirements_age_range check (age_minimum is null or age_minimum between 18 and 100),
  constraint job_requirements_additional_length check (additional_requirements is null or char_length(additional_requirements) <= 1000)
);

create table public.saved_jobs (
  user_id uuid not null references public.worker_profiles (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create index saved_jobs_user_created_at_idx on public.saved_jobs (user_id, created_at desc);

create function public.set_job_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.latitude is null or new.longitude is null then
    new.location := null;
  else
    new.location := extensions.st_setsrid(
      extensions.st_makepoint(new.longitude, new.latitude), 4326
    )::extensions.geography;
  end if;
  return new;
end;
$$;

create trigger jobs_set_location
before insert or update of latitude, longitude on public.jobs
for each row execute function public.set_job_location();

create trigger job_categories_set_updated_at
before update on public.job_categories
for each row execute function public.set_updated_at();

create trigger jobs_set_updated_at
before update on public.jobs
for each row execute function public.set_updated_at();

create trigger job_requirements_set_updated_at
before update on public.job_requirements
for each row execute function public.set_updated_at();

create function public.validate_job_payload(p_job jsonb, p_schedules jsonb, p_requirements jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  schedule jsonb;
  schedule_kind text;
  start_time_value time;
  end_time_value time;
  work_date_value date;
  end_day_offset integer;
  recurrence_days_value smallint[];
  skills_value text[];
  languages_value text[];
begin
  if jsonb_typeof(p_job) <> 'object'
    or jsonb_typeof(p_schedules) <> 'array'
    or jsonb_array_length(p_schedules) not between 1 and 50
    or jsonb_typeof(p_requirements) <> 'object' then
    raise exception 'Invalid vacancy details' using errcode = '23514';
  end if;

  if char_length(btrim(coalesce(p_job ->> 'title', ''))) not between 3 and 100
    or char_length(btrim(coalesce(p_job ->> 'description', ''))) not between 20 and 5000
    or char_length(btrim(coalesce(p_job ->> 'address', ''))) not between 5 and 240
    or char_length(btrim(coalesce(p_job ->> 'locality', ''))) not between 2 and 80
    or (p_job ->> 'workersNeeded')::integer not between 1 and 100
    or (p_job ->> 'applicationDeadline')::timestamptz <= now()
    or (p_job ->> 'vacancyExpiresAt')::timestamptz <= (p_job ->> 'applicationDeadline')::timestamptz then
    raise exception 'Invalid vacancy details' using errcode = '23514';
  end if;

  if coalesce((p_job ->> 'isNegotiable')::boolean, false) = false
    and coalesce((p_job ->> 'payAmount')::numeric, 0) <= 0 then
    raise exception 'A positive pay amount or negotiable label is required' using errcode = '23514';
  end if;
  if coalesce((p_job ->> 'payAmount')::numeric, 1) <= 0
    or ((p_job ->> 'paymentUnit') = 'NEGOTIABLE' and not coalesce((p_job ->> 'isNegotiable')::boolean, false)) then
    raise exception 'Invalid compensation details' using errcode = '23514';
  end if;

  select coalesce(array_agg(btrim(value)), '{}') into skills_value
  from jsonb_array_elements_text(coalesce(p_requirements -> 'requiredSkills', '[]'::jsonb)) as item(value);
  select coalesce(array_agg(btrim(value)), '{}') into languages_value
  from jsonb_array_elements_text(coalesce(p_requirements -> 'languageRequirements', '[]'::jsonb)) as item(value);
  if cardinality(skills_value) > 20 or cardinality(languages_value) > 10
    or exists (select 1 from unnest(skills_value || languages_value) as item(value) where char_length(value) not between 1 and 60)
    or coalesce((p_requirements ->> 'minimumExperienceYears')::numeric, 0) not between 0 and 60
    or coalesce((p_requirements ->> 'ageMinimum')::integer, 18) not between 18 and 100
    or char_length(coalesce(p_requirements ->> 'additionalRequirements', '')) > 1000 then
    raise exception 'Invalid job requirements' using errcode = '23514';
  end if;

  for schedule in select value from jsonb_array_elements(p_schedules)
  loop
    schedule_kind := schedule ->> 'kind';
    if coalesce((schedule ->> 'breakMinutes')::integer, -1) not between 0 and 240 then
      raise exception 'Invalid break duration' using errcode = '23514';
    end if;
    if schedule_kind = 'SPECIFIC' then
      work_date_value := (schedule ->> 'workDate')::date;
      start_time_value := (schedule ->> 'startTime')::time;
      end_time_value := (schedule ->> 'endTime')::time;
      end_day_offset := coalesce((schedule ->> 'endDayOffset')::integer, 0);
      if end_day_offset not between 0 and 1
        or (work_date_value::timestamp + start_time_value) at time zone 'Asia/Kolkata' <= now()
        or ((work_date_value::timestamp + end_time_value + end_day_offset * interval '1 day') at time zone 'Asia/Kolkata')
          <= ((work_date_value::timestamp + start_time_value) at time zone 'Asia/Kolkata')
        or ((work_date_value::timestamp + end_time_value + end_day_offset * interval '1 day') at time zone 'Asia/Kolkata')
          > ((work_date_value::timestamp + start_time_value) at time zone 'Asia/Kolkata') + interval '24 hours' then
        raise exception 'Invalid shift date or time' using errcode = '23514';
      end if;
    elsif schedule_kind = 'RECURRING' then
      start_time_value := (schedule ->> 'startTime')::time;
      end_time_value := (schedule ->> 'endTime')::time;
      work_date_value := (schedule ->> 'recurrenceStartDate')::date;
      recurrence_days_value := array(
        select distinct value::smallint from jsonb_array_elements_text(schedule -> 'recurrenceDays') as day(value)
      );
      if start_time_value = end_time_value
        or work_date_value < (now() at time zone 'Asia/Kolkata')::date
        or (schedule ->> 'recurrenceUntil')::date < work_date_value
        or (schedule ->> 'recurrenceUntil')::date > (work_date_value + interval '1 year')::date
        or cardinality(recurrence_days_value) not between 1 and 7
        or not (recurrence_days_value <@ array[0,1,2,3,4,5,6]::smallint[]) then
        raise exception 'Invalid recurring schedule' using errcode = '23514';
      end if;
    elsif schedule_kind <> 'FLEXIBLE' then
      raise exception 'Unknown schedule type' using errcode = '23514';
    end if;
  end loop;
end;
$$;

create function public.create_job_with_details(p_job jsonb, p_schedules jsonb, p_requirements jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
  employer_business public.businesses%rowtype;
  created_job_id uuid;
  schedule jsonb;
  schedule_kind_value public.schedule_kind;
  work_date_value date;
  start_time_value time;
  end_time_value time;
  end_day_offset integer;
  recurrence_days_value smallint[];
begin
  if user_id is null or not exists (
    select 1 from public.profiles where id = user_id and role = 'employer'::public.user_role
  ) then
    raise exception 'Employer account required' using errcode = '42501';
  end if;
  perform public.validate_job_payload(p_job, p_schedules, p_requirements);

  select * into employer_business from public.businesses where owner_id = user_id;
  if employer_business.id is null then
    raise exception 'Complete your employer profile before posting a vacancy' using errcode = '23503';
  end if;
  if not exists (
    select 1 from public.job_categories where id = (p_job ->> 'categoryId')::uuid and is_active
  ) then
    raise exception 'Choose an active job category' using errcode = '23503';
  end if;

  insert into public.jobs (
    owner_id, business_id, business_name_snapshot, employer_verified_snapshot, category_id,
    title, description, job_type, workers_needed, address, locality, city, latitude, longitude,
    pay_amount, payment_unit, payment_frequency, is_negotiable, has_food, has_accommodation,
    application_deadline, vacancy_expires_at
  ) values (
    user_id, employer_business.id, employer_business.name, false, (p_job ->> 'categoryId')::uuid,
    btrim(p_job ->> 'title'), btrim(p_job ->> 'description'), (p_job ->> 'jobType')::public.job_type,
    (p_job ->> 'workersNeeded')::smallint, btrim(p_job ->> 'address'), btrim(p_job ->> 'locality'),
    employer_business.city, nullif(p_job ->> 'latitude', '')::double precision,
    nullif(p_job ->> 'longitude', '')::double precision, nullif(p_job ->> 'payAmount', '')::numeric,
    (p_job ->> 'paymentUnit')::public.payment_unit,
    (p_job ->> 'paymentFrequency')::public.payment_frequency,
    coalesce((p_job ->> 'isNegotiable')::boolean, false),
    coalesce((p_job ->> 'hasFood')::boolean, false),
    coalesce((p_job ->> 'hasAccommodation')::boolean, false),
    (p_job ->> 'applicationDeadline')::timestamptz,
    (p_job ->> 'vacancyExpiresAt')::timestamptz
  ) returning id into created_job_id;

  for schedule in select value from jsonb_array_elements(p_schedules)
  loop
    schedule_kind_value := (schedule ->> 'kind')::public.schedule_kind;
    if schedule_kind_value = 'SPECIFIC' then
      work_date_value := (schedule ->> 'workDate')::date;
      start_time_value := (schedule ->> 'startTime')::time;
      end_time_value := (schedule ->> 'endTime')::time;
      end_day_offset := coalesce((schedule ->> 'endDayOffset')::integer, 0);
      insert into public.job_schedules (job_id, kind, work_date, start_at, end_at, break_duration_minutes)
      values (
        created_job_id, schedule_kind_value, work_date_value,
        (work_date_value::timestamp + start_time_value) at time zone 'Asia/Kolkata',
        (work_date_value::timestamp + end_time_value + end_day_offset * interval '1 day') at time zone 'Asia/Kolkata',
        (schedule ->> 'breakMinutes')::smallint
      );
    elsif schedule_kind_value = 'RECURRING' then
      recurrence_days_value := array(
        select distinct value::smallint from jsonb_array_elements_text(schedule -> 'recurrenceDays') as day(value)
      );
      insert into public.job_schedules (
        job_id, kind, start_time, end_time, ends_next_day, recurrence_start_date,
        recurrence_until, recurrence_days, break_duration_minutes
      ) values (
        created_job_id, schedule_kind_value,
        (schedule ->> 'startTime')::time, (schedule ->> 'endTime')::time,
        (schedule ->> 'endTime')::time < (schedule ->> 'startTime')::time,
        (schedule ->> 'recurrenceStartDate')::date, (schedule ->> 'recurrenceUntil')::date,
        recurrence_days_value, (schedule ->> 'breakMinutes')::smallint
      );
    else
      insert into public.job_schedules (job_id, kind, break_duration_minutes)
      values (created_job_id, schedule_kind_value, (schedule ->> 'breakMinutes')::smallint);
    end if;
  end loop;

  insert into public.job_requirements (
    job_id, required_skills, minimum_experience_years, language_requirements, age_minimum, additional_requirements
  ) values (
    created_job_id,
    coalesce(array(select btrim(value) from jsonb_array_elements_text(coalesce(p_requirements -> 'requiredSkills', '[]'::jsonb)) as item(value)), '{}'),
    nullif(p_requirements ->> 'minimumExperienceYears', '')::numeric,
    coalesce(array(select btrim(value) from jsonb_array_elements_text(coalesce(p_requirements -> 'languageRequirements', '[]'::jsonb)) as item(value)), '{}'),
    nullif(p_requirements ->> 'ageMinimum', '')::smallint,
    nullif(btrim(p_requirements ->> 'additionalRequirements'), '')
  );
  return created_job_id;
end;
$$;

create function public.update_job_with_details(p_job_id uuid, p_job jsonb, p_schedules jsonb, p_requirements jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
  current_job public.jobs%rowtype;
  employer_business public.businesses%rowtype;
  schedule jsonb;
  schedule_kind_value public.schedule_kind;
  work_date_value date;
  start_time_value time;
  end_time_value time;
  end_day_offset integer;
  recurrence_days_value smallint[];
begin
  if user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into current_job from public.jobs where id = p_job_id and owner_id = user_id for update;
  if current_job.id is null or current_job.status not in ('DRAFT', 'ACTIVE', 'PAUSED') then
    raise exception 'This vacancy cannot be edited' using errcode = '42501';
  end if;
  perform public.validate_job_payload(p_job, p_schedules, p_requirements);
  if not exists (
    select 1 from public.job_categories where id = (p_job ->> 'categoryId')::uuid and is_active
  ) then
    raise exception 'Choose an active job category' using errcode = '23503';
  end if;
  select * into employer_business from public.businesses where id = current_job.business_id and owner_id = user_id;
  if employer_business.id is null then
    raise exception 'Business access denied' using errcode = '42501';
  end if;

  update public.jobs set
    business_name_snapshot = employer_business.name,
    category_id = (p_job ->> 'categoryId')::uuid,
    title = btrim(p_job ->> 'title'),
    description = btrim(p_job ->> 'description'),
    job_type = (p_job ->> 'jobType')::public.job_type,
    workers_needed = (p_job ->> 'workersNeeded')::smallint,
    address = btrim(p_job ->> 'address'),
    locality = btrim(p_job ->> 'locality'),
    latitude = nullif(p_job ->> 'latitude', '')::double precision,
    longitude = nullif(p_job ->> 'longitude', '')::double precision,
    pay_amount = nullif(p_job ->> 'payAmount', '')::numeric,
    payment_unit = (p_job ->> 'paymentUnit')::public.payment_unit,
    payment_frequency = (p_job ->> 'paymentFrequency')::public.payment_frequency,
    is_negotiable = coalesce((p_job ->> 'isNegotiable')::boolean, false),
    has_food = coalesce((p_job ->> 'hasFood')::boolean, false),
    has_accommodation = coalesce((p_job ->> 'hasAccommodation')::boolean, false),
    application_deadline = (p_job ->> 'applicationDeadline')::timestamptz,
    vacancy_expires_at = (p_job ->> 'vacancyExpiresAt')::timestamptz,
    last_confirmed_at = case when current_job.status = 'ACTIVE' then now() else last_confirmed_at end
  where id = p_job_id;

  delete from public.job_schedules where job_id = p_job_id;
  for schedule in select value from jsonb_array_elements(p_schedules)
  loop
    schedule_kind_value := (schedule ->> 'kind')::public.schedule_kind;
    if schedule_kind_value = 'SPECIFIC' then
      work_date_value := (schedule ->> 'workDate')::date;
      start_time_value := (schedule ->> 'startTime')::time;
      end_time_value := (schedule ->> 'endTime')::time;
      end_day_offset := coalesce((schedule ->> 'endDayOffset')::integer, 0);
      insert into public.job_schedules (job_id, kind, work_date, start_at, end_at, break_duration_minutes)
      values (
        p_job_id, schedule_kind_value, work_date_value,
        (work_date_value::timestamp + start_time_value) at time zone 'Asia/Kolkata',
        (work_date_value::timestamp + end_time_value + end_day_offset * interval '1 day') at time zone 'Asia/Kolkata',
        (schedule ->> 'breakMinutes')::smallint
      );
    elsif schedule_kind_value = 'RECURRING' then
      recurrence_days_value := array(
        select distinct value::smallint from jsonb_array_elements_text(schedule -> 'recurrenceDays') as day(value)
      );
      insert into public.job_schedules (
        job_id, kind, start_time, end_time, ends_next_day, recurrence_start_date,
        recurrence_until, recurrence_days, break_duration_minutes
      ) values (
        p_job_id, schedule_kind_value,
        (schedule ->> 'startTime')::time, (schedule ->> 'endTime')::time,
        (schedule ->> 'endTime')::time < (schedule ->> 'startTime')::time,
        (schedule ->> 'recurrenceStartDate')::date, (schedule ->> 'recurrenceUntil')::date,
        recurrence_days_value, (schedule ->> 'breakMinutes')::smallint
      );
    else
      insert into public.job_schedules (job_id, kind, break_duration_minutes)
      values (p_job_id, schedule_kind_value, (schedule ->> 'breakMinutes')::smallint);
    end if;
  end loop;

  insert into public.job_requirements (
    job_id, required_skills, minimum_experience_years, language_requirements, age_minimum, additional_requirements
  ) values (
    p_job_id,
    coalesce(array(select btrim(value) from jsonb_array_elements_text(coalesce(p_requirements -> 'requiredSkills', '[]'::jsonb)) as item(value)), '{}'),
    nullif(p_requirements ->> 'minimumExperienceYears', '')::numeric,
    coalesce(array(select btrim(value) from jsonb_array_elements_text(coalesce(p_requirements -> 'languageRequirements', '[]'::jsonb)) as item(value)), '{}'),
    nullif(p_requirements ->> 'ageMinimum', '')::smallint,
    nullif(btrim(p_requirements ->> 'additionalRequirements'), '')
  ) on conflict (job_id) do update set
    required_skills = excluded.required_skills,
    minimum_experience_years = excluded.minimum_experience_years,
    language_requirements = excluded.language_requirements,
    age_minimum = excluded.age_minimum,
    additional_requirements = excluded.additional_requirements;
end;
$$;

create function public.transition_job_status(p_job_id uuid, p_action text)
returns public.job_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
  current_status public.job_status;
  next_status public.job_status;
  expiration timestamptz;
begin
  if user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select status, vacancy_expires_at into current_status, expiration
  from public.jobs where id = p_job_id and owner_id = user_id for update;
  if current_status is null then
    raise exception 'Vacancy not found' using errcode = 'P0002';
  end if;

  if p_action = 'publish' and current_status = 'DRAFT'
    and exists (select 1 from public.jobs where id = p_job_id and application_deadline > now() and vacancy_expires_at > now()) then
    next_status := 'ACTIVE';
  elsif p_action = 'pause' and current_status = 'ACTIVE' then
    next_status := 'PAUSED';
  elsif p_action = 'reactivate' and current_status = 'PAUSED' and expiration > now()
    and exists (select 1 from public.jobs where id = p_job_id and application_deadline > now()) then
    next_status := 'ACTIVE';
  elsif p_action = 'fill' and current_status in ('ACTIVE', 'PAUSED') then
    next_status := 'FILLED';
  elsif p_action = 'cancel' and current_status in ('DRAFT', 'ACTIVE', 'PAUSED') then
    next_status := 'CANCELLED';
  else
    raise exception 'That vacancy status change is not allowed' using errcode = '23514';
  end if;

  update public.jobs set
    status = next_status,
    published_at = case when next_status = 'ACTIVE' then coalesce(published_at, now()) else published_at end,
    last_confirmed_at = case when next_status = 'ACTIVE' then now() else last_confirmed_at end
  where id = p_job_id;
  return next_status;
end;
$$;

create function public.expire_owned_jobs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
  expired_count integer;
begin
  if user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  update public.jobs set status = 'EXPIRED'
  where owner_id = user_id and status in ('ACTIVE', 'PAUSED')
    and (application_deadline <= now() or vacancy_expires_at <= now());
  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

create function public.search_active_jobs(
  p_query text default null,
  p_category_id uuid default null,
  p_locality text default null,
  p_job_type public.job_type default null,
  p_min_pay numeric default null,
  p_max_pay numeric default null,
  p_start_date date default null,
  p_verified_only boolean default false,
  p_urgent_only boolean default false,
  p_food boolean default false,
  p_accommodation boolean default false,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_radius_km double precision default null,
  p_sort text default 'newest',
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  description text,
  business_name text,
  employer_verified boolean,
  category_id uuid,
  category_name text,
  category_slug text,
  job_type public.job_type,
  status public.job_status,
  workers_needed smallint,
  address text,
  locality text,
  city text,
  latitude double precision,
  longitude double precision,
  pay_amount numeric,
  payment_unit public.payment_unit,
  payment_frequency public.payment_frequency,
  is_negotiable boolean,
  has_food boolean,
  has_accommodation boolean,
  application_deadline timestamptz,
  vacancy_expires_at timestamptz,
  published_at timestamptz,
  schedules jsonb,
  distance_km double precision,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with matched as (
    select j.*, c.name as category_label, c.slug as category_key,
      case when j.location is null or p_latitude is null or p_longitude is null then null
        else extensions.st_distance(
          j.location,
          extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography
        ) / 1000.0
      end as distance_value
    from public.jobs as j
    join public.job_categories as c on c.id = j.category_id
    where j.status = 'ACTIVE'
      and j.application_deadline > now()
      and j.vacancy_expires_at > now()
      and c.is_active
      and (p_query is null or btrim(p_query) = ''
        or j.search_document @@ websearch_to_tsquery('simple', p_query)
        or exists (
          select 1 from public.job_requirements as r
          where r.job_id = j.id
            and to_tsvector('simple', coalesce(array_to_string(r.required_skills || r.language_requirements, ' '), ''))
              @@ websearch_to_tsquery('simple', p_query)
        ))
      and (p_category_id is null or j.category_id = p_category_id)
      and (p_locality is null or lower(j.locality) = lower(btrim(p_locality)))
      and (p_job_type is null or j.job_type = p_job_type)
      and (p_min_pay is null or (j.pay_amount is not null and j.pay_amount >= p_min_pay))
      and (p_max_pay is null or (j.pay_amount is not null and j.pay_amount <= p_max_pay))
      and (not coalesce(p_verified_only, false) or j.employer_verified_snapshot)
      and (not coalesce(p_urgent_only, false) or j.job_type = 'URGENT')
      and (not coalesce(p_food, false) or j.has_food)
      and (not coalesce(p_accommodation, false) or j.has_accommodation)
      and (p_radius_km is null or (p_latitude is not null and p_longitude is not null and j.location is not null and
        extensions.st_dwithin(
          j.location,
          extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography,
          p_radius_km * 1000.0
        )))
      and (p_start_date is null or exists (
        select 1 from public.job_schedules as s
        where s.job_id = j.id and (
          (s.kind = 'SPECIFIC' and s.work_date >= p_start_date)
          or (s.kind = 'RECURRING' and s.recurrence_until >= p_start_date)
          or s.kind = 'FLEXIBLE'
        )
      ))
  ), counted as (
    select matched.*, count(*) over () as result_count
    from matched
  )
  select
    counted.id, counted.title, counted.description, counted.business_name_snapshot,
    counted.employer_verified_snapshot, counted.category_id, counted.category_label,
    counted.category_key, counted.job_type, counted.status, counted.workers_needed,
    counted.address, counted.locality, counted.city, counted.latitude, counted.longitude,
    counted.pay_amount, counted.payment_unit, counted.payment_frequency, counted.is_negotiable,
    counted.has_food, counted.has_accommodation, counted.application_deadline,
    counted.vacancy_expires_at, counted.published_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'kind', s.kind, 'work_date', s.work_date, 'start_at', s.start_at,
        'end_at', s.end_at, 'start_time', s.start_time, 'end_time', s.end_time,
        'ends_next_day', s.ends_next_day, 'recurrence_start_date', s.recurrence_start_date,
        'recurrence_until', s.recurrence_until, 'recurrence_days', s.recurrence_days,
        'break_duration_minutes', s.break_duration_minutes, 'timezone', s.timezone
      ) order by s.work_date nulls last, s.start_at nulls last, s.start_time nulls last)
      from public.job_schedules as s where s.job_id = counted.id
    ), '[]'::jsonb),
    counted.distance_value, counted.result_count
  from counted
  order by
    case when p_sort = 'nearest' and p_latitude is not null and p_longitude is not null then counted.distance_value end asc nulls last,
    case when p_sort = 'pay' then counted.pay_amount end desc nulls last,
    case when p_sort in ('newest', 'nearest', 'pay') then counted.published_at end desc nulls last,
    counted.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.set_job_location() from public, anon, authenticated;
revoke all on function public.validate_job_payload(jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.create_job_with_details(jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.update_job_with_details(uuid, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.transition_job_status(uuid, text) from public, anon;
revoke all on function public.expire_owned_jobs() from public, anon;
revoke all on function public.search_active_jobs(text, uuid, text, public.job_type, numeric, numeric, date, boolean, boolean, boolean, boolean, double precision, double precision, double precision, text, integer, integer) from public;
grant execute on function public.create_job_with_details(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.update_job_with_details(uuid, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.transition_job_status(uuid, text) to authenticated;
grant execute on function public.expire_owned_jobs() to authenticated;
grant execute on function public.search_active_jobs(text, uuid, text, public.job_type, numeric, numeric, date, boolean, boolean, boolean, boolean, double precision, double precision, double precision, text, integer, integer) to anon, authenticated;

alter table public.job_categories enable row level security;
alter table public.jobs enable row level security;
alter table public.job_schedules enable row level security;
alter table public.job_requirements enable row level security;
alter table public.saved_jobs enable row level security;

revoke all on table public.job_categories, public.jobs, public.job_schedules, public.job_requirements, public.saved_jobs from anon, authenticated;
grant select on table public.job_categories, public.jobs, public.job_schedules, public.job_requirements to anon, authenticated;
grant select, insert, delete on table public.saved_jobs to authenticated;

create policy "job_categories_read_active"
on public.job_categories for select to anon, authenticated
using (is_active);

create policy "jobs_read_active_public"
on public.jobs for select to anon, authenticated
using (status = 'ACTIVE' and application_deadline > now() and vacancy_expires_at > now());

create policy "jobs_read_owner_or_admin"
on public.jobs for select to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));

create policy "job_schedules_read_public_or_owner"
on public.job_schedules for select to anon, authenticated
using (
  exists (
    select 1 from public.jobs as j
    where j.id = job_schedules.job_id
      and j.status = 'ACTIVE' and j.application_deadline > now() and j.vacancy_expires_at > now()
  )
);

create policy "job_schedules_read_owner_or_admin"
on public.job_schedules for select to authenticated
using (exists (
  select 1 from public.jobs as j
  where j.id = job_schedules.job_id
    and (j.owner_id = (select auth.uid()) or (select public.is_admin()))
));

create policy "job_requirements_read_public_or_owner"
on public.job_requirements for select to anon, authenticated
using (exists (
  select 1 from public.jobs as j
  where j.id = job_requirements.job_id
    and j.status = 'ACTIVE' and j.application_deadline > now() and j.vacancy_expires_at > now()
));

create policy "job_requirements_read_owner_or_admin"
on public.job_requirements for select to authenticated
using (exists (
  select 1 from public.jobs as j
  where j.id = job_requirements.job_id
    and (j.owner_id = (select auth.uid()) or (select public.is_admin()))
));

create policy "saved_jobs_read_own"
on public.saved_jobs for select to authenticated
using (user_id = (select auth.uid()));

create policy "saved_jobs_insert_own_active"
on public.saved_jobs for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.profiles as p
    where p.id = (select auth.uid()) and p.role = 'worker'::public.user_role
  )
  and exists (
    select 1 from public.jobs as j
    where j.id = saved_jobs.job_id and j.status = 'ACTIVE' and j.application_deadline > now() and j.vacancy_expires_at > now()
  )
);

create policy "saved_jobs_delete_own"
on public.saved_jobs for delete to authenticated
using (user_id = (select auth.uid()));

comment on table public.jobs is 'Public job fields are discoverable only while ACTIVE and not expired; edits are performed through guarded database functions.';
comment on column public.jobs.location is 'PostGIS geography for radius and nearest search. Coordinates are optional.';
comment on table public.job_schedules is 'Normalized specific-date, recurring and flexible schedule records in Asia/Kolkata.';
comment on table public.saved_jobs is 'Worker-owned bookmarks for active vacancies.';
