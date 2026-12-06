begin;
select plan(16);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, phone, phone_confirmed_at
) values
  ('20000000-0000-4000-8000-000000000001', null, 'authenticated', 'authenticated', 'market-worker@shiftnear.invalid', '', now(), '{"provider":"phone","providers":["phone"]}', '{"account_type":"worker"}', now(), now(), '+15550000011', now()),
  ('20000000-0000-4000-8000-000000000002', null, 'authenticated', 'authenticated', 'market-employer@shiftnear.invalid', '', now(), '{"provider":"phone","providers":["phone"]}', '{"account_type":"employer"}', now(), now(), '+15550000012', now());

select is((select count(*) from public.job_categories where is_active), 12::bigint, 'seeded marketplace categories are available');

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$select public.complete_employer_onboarding('Marketplace Employer', 'Test Whitefield Cafe', 'Cafe', '12 Main Road, Whitefield', 'Whitefield')$$,
  'employer can create a business profile before posting'
);
select set_config('test.market_category_id', (select id::text from public.job_categories where slug = 'cafe-bakery'), true);
select lives_ok($$
  select set_config('test.market_job_id', public.create_job_with_details(
    jsonb_build_object(
      'categoryId', current_setting('test.market_category_id'),
      'title', 'Weekend cafe assistant',
      'description', 'Support weekend service, prepare the counter and welcome local customers.',
      'jobType', 'WEEKEND',
      'workersNeeded', 2,
      'address', '12 Main Road, Whitefield',
      'locality', 'Whitefield',
      'latitude', null,
      'longitude', null,
      'payAmount', 900,
      'paymentUnit', 'PER_SHIFT',
      'paymentFrequency', 'AFTER_SHIFT',
      'isNegotiable', false,
      'hasFood', true,
      'hasAccommodation', false,
      'applicationDeadline', now() + interval '1 day',
      'vacancyExpiresAt', now() + interval '8 days'
    ),
    jsonb_build_array(jsonb_build_object(
      'kind', 'SPECIFIC',
      'workDate', (now() at time zone 'Asia/Kolkata')::date + 1,
      'startTime', '09:00',
      'endTime', '17:00',
      'endDayOffset', 0,
      'breakMinutes', 30
    )),
    jsonb_build_object('requiredSkills', jsonb_build_array('Customer service'), 'minimumExperienceYears', null,
      'languageRequirements', jsonb_build_array('Kannada'), 'ageMinimum', 18, 'additionalRequirements', null)
  )::text, true)
$$, 'employer can create a complete vacancy with schedule and requirements');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.jobs where id = current_setting('test.market_job_id')::uuid), 0::bigint, 'worker cannot see a draft vacancy');
select throws_ok(
  $$select public.transition_job_status(current_setting('test.market_job_id')::uuid, 'publish')$$,
  'P0002', 'Vacancy not found', 'worker cannot publish another employer vacancy'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.transition_job_status(current_setting('test.market_job_id')::uuid, 'publish')$$, 'employer can publish their draft vacancy');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.jobs where id = current_setting('test.market_job_id')::uuid), 1::bigint, 'worker can view an active vacancy');
select is((select count(*) from public.search_active_jobs(p_locality => 'Whitefield') where id = current_setting('test.market_job_id')::uuid), 1::bigint, 'active vacancy appears in search');
select lives_ok($$insert into public.saved_jobs (user_id, job_id) values (auth.uid(), current_setting('test.market_job_id')::uuid)$$, 'worker can save an active vacancy');
select is((select count(*) from public.saved_jobs where user_id = auth.uid()), 1::bigint, 'worker can read their saved vacancy');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.saved_jobs), 0::bigint, 'employer cannot read a worker saved list');
select lives_ok($$select public.transition_job_status(current_setting('test.market_job_id')::uuid, 'pause')$$, 'employer can pause their vacancy');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.jobs where id = current_setting('test.market_job_id')::uuid), 0::bigint, 'paused vacancy is hidden from workers');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.transition_job_status(current_setting('test.market_job_id')::uuid, 'reactivate')$$, 'employer can reactivate an unexpired vacancy');
select lives_ok($$select public.transition_job_status(current_setting('test.market_job_id')::uuid, 'fill')$$, 'employer can mark the vacancy filled');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.jobs where id = current_setting('test.market_job_id')::uuid), 0::bigint, 'filled vacancy is hidden from workers');

reset role;
select * from finish();
rollback;
