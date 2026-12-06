create type public.user_role as enum ('worker', 'employer', 'admin');

create type public.employer_verification_status as enum (
  'UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  role public.user_role not null default 'worker',
  full_name text,
  avatar_url text,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (full_name is null or char_length(full_name) between 2 and 80)
);

create unique index profiles_phone_unique on public.profiles (phone) where phone is not null;
create index profiles_role_created_at_idx on public.profiles (role, created_at desc);

create table public.worker_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  date_of_birth date,
  bio text,
  skills text[] not null default '{}',
  preferred_localities text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint worker_profiles_skills_count check (cardinality(skills) <= 12)
);

create table public.employer_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  verification_status public.employer_verification_status not null default 'UNVERIFIED',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.employer_profiles (id) on delete cascade,
  name text not null,
  category text not null,
  address text not null,
  locality text not null,
  city text not null default 'Bengaluru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_name_length check (char_length(name) between 2 and 120),
  constraint businesses_category_length check (char_length(category) between 2 and 80),
  constraint businesses_address_length check (char_length(address) between 5 and 240),
  constraint businesses_locality_length check (char_length(locality) between 2 and 80)
);

create index businesses_locality_idx on public.businesses (locality);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger worker_profiles_set_updated_at
before update on public.worker_profiles
for each row execute function public.set_updated_at();

create trigger employer_profiles_set_updated_at
before update on public.employer_profiles
for each row execute function public.set_updated_at();

create trigger businesses_set_updated_at
before update on public.businesses
for each row execute function public.set_updated_at();

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_role public.user_role;
begin
  account_role := case new.raw_user_meta_data ->> 'account_type'
    when 'employer' then 'employer'::public.user_role
    else 'worker'::public.user_role
  end;

  insert into public.profiles (id, phone, role)
  values (new.id, new.phone, account_role);

  if account_role = 'worker' then
    insert into public.worker_profiles (id) values (new.id);
  else
    insert into public.employer_profiles (id) values (new.id);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'::public.user_role
  );
$$;

create function public.complete_worker_onboarding(
  p_full_name text,
  p_date_of_birth date,
  p_locality text,
  p_skills text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
begin
  if user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles where id = user_id and role = 'worker'::public.user_role
  ) then
    raise exception 'Worker account required' using errcode = '42501';
  end if;
  if p_date_of_birth is null or p_date_of_birth >
    ((now() at time zone 'Asia/Kolkata')::date - interval '18 years')::date then
    raise exception 'Workers must be at least 18 years old' using errcode = '23514';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 80
    or p_locality is null or char_length(btrim(p_locality)) not between 2 and 80
    or coalesce(cardinality(p_skills), 0) > 12
    or exists (
      select 1 from unnest(coalesce(p_skills, '{}')) as skill
      where char_length(btrim(skill)) not between 1 and 40
    ) then
    raise exception 'Invalid worker profile details' using errcode = '23514';
  end if;

  update public.profiles
  set full_name = btrim(p_full_name), onboarding_completed_at = now()
  where id = user_id;
  update public.worker_profiles
  set date_of_birth = p_date_of_birth,
      preferred_localities = array[btrim(p_locality)],
      skills = coalesce(p_skills, '{}')
  where id = user_id;
end;
$$;

create function public.complete_employer_onboarding(
  p_full_name text,
  p_business_name text,
  p_business_category text,
  p_business_address text,
  p_locality text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_id uuid := auth.uid();
begin
  if user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles where id = user_id and role = 'employer'::public.user_role
  ) then
    raise exception 'Employer account required' using errcode = '42501';
  end if;
  if p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 80
    or p_business_name is null or char_length(btrim(p_business_name)) not between 2 and 120
    or p_business_category is null or char_length(btrim(p_business_category)) not between 2 and 80
    or p_business_address is null or char_length(btrim(p_business_address)) not between 5 and 240
    or p_locality is null or char_length(btrim(p_locality)) not between 2 and 80 then
    raise exception 'Invalid business profile details' using errcode = '23514';
  end if;

  update public.profiles
  set full_name = btrim(p_full_name), onboarding_completed_at = now()
  where id = user_id;
  insert into public.businesses (owner_id, name, category, address, locality)
  values (user_id, btrim(p_business_name), btrim(p_business_category), btrim(p_business_address), btrim(p_locality))
  on conflict (owner_id) do update
  set name = excluded.name,
      category = excluded.category,
      address = excluded.address,
      locality = excluded.locality;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.complete_worker_onboarding(text, date, text, text[]) from public, anon;
revoke all on function public.complete_employer_onboarding(text, text, text, text, text) from public, anon;
grant execute on function public.complete_worker_onboarding(text, date, text, text[]) to authenticated;
grant execute on function public.complete_employer_onboarding(text, text, text, text, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.employer_profiles enable row level security;
alter table public.businesses enable row level security;

revoke all on table public.profiles, public.worker_profiles, public.employer_profiles, public.businesses from anon, authenticated;
grant select on table public.profiles, public.worker_profiles, public.employer_profiles, public.businesses to authenticated;

create policy "profiles_read_self_or_admin"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "worker_profiles_read_self_or_admin"
on public.worker_profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "employer_profiles_read_self_or_admin"
on public.employer_profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "businesses_read_owner_or_admin"
on public.businesses for select to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));

comment on type public.user_role is 'Assigned by the auth-user trigger; clients cannot promote their own role.';
comment on table public.profiles is 'Private identity and role record. Users may read their own row only.';
comment on table public.businesses is 'Private employer business details until a public listing policy is added.';
