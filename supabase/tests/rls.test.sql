begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, phone, phone_confirmed_at
) values
  ('10000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', 'worker-test@shiftnear.invalid', '', now(), '{"provider":"phone","providers":["phone"]}', '{"account_type":"worker"}', now(), now(), '+15550000001', now()),
  ('10000000-0000-4000-8000-000000000002', null, 'authenticated', 'authenticated', 'employer-test@shiftnear.invalid', '', now(), '{"provider":"phone","providers":["phone"]}', '{"account_type":"employer"}', now(), now(), '+15550000002', now()),
  ('10000000-0000-4000-8000-000000000003', null, 'authenticated', 'authenticated', 'admin-test@shiftnear.invalid', '', now(), '{"provider":"phone","providers":["phone"]}', '{"account_type":"admin"}', now(), now(), '+15550000003', now());

select is(
  (select role::text from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  'worker',
  'new worker account receives a worker profile'
);
select is(
  (select role::text from public.profiles where id = '10000000-0000-4000-8000-000000000003'),
  'worker',
  'client supplied admin metadata cannot create an admin'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.profiles), 1::bigint, 'worker can read only their own profile');
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'worker cannot change their role'
);
select throws_ok(
  $$insert into public.businesses (owner_id, name, category, address, locality) values ('10000000-0000-4000-8000-000000000001', 'Cafe', 'Cafe', 'Main street 1', 'Whitefield')$$,
  '42501', null, 'worker cannot create employer business records'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$select public.complete_employer_onboarding('Test Employer', 'Test Cafe', 'Cafe', '12 Main Road, Whitefield', 'Whitefield')$$,
  'employer can complete onboarding through the guarded function'
);
select is(
  (select count(*) from public.businesses where owner_id = '10000000-0000-4000-8000-000000000002'),
  1::bigint,
  'employer onboarding creates one owned business'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.businesses), 0::bigint, 'worker cannot read another account business details');

reset role;
select * from finish();
rollback;
