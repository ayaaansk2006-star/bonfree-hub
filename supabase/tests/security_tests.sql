-- =============================================================================
--  BONFREE-HUB — Database security & logic tests
-- -----------------------------------------------------------------------------
--  Run in Supabase → SQL Editor AFTER schema.sql (seed.sql optional).
--  Everything runs inside ONE transaction that is ROLLED BACK at the end,
--  so no test data is left behind.
--
--  Each check prints "PASS: …" as a NOTICE (visible in the editor's output /
--  notices panel). Any failure stops the script with an error starting "FAIL:".
--  If the script finishes without an error, ALL tests passed.
--  If it fails part-way, run:  rollback;  before running it again.
-- =============================================================================
begin;

-- ---------- Test accounts (fake auth users; removed by the rollback) ----------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'admin.test@bonfree.invalid',    '{"full_name":"Test Admin","phone":"+440000000901"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'staff.test@bonfree.invalid',    '{"full_name":"Test Staff","phone":"+440000000902"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000c', 'customer.c@bonfree.invalid',    '{"full_name":"Customer Cee","phone":"+440000000903"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000d', 'customer.d@bonfree.invalid',    '{"full_name":"Customer Dee","phone":"+440000000904"}', 'authenticated', 'authenticated');

do $$ begin
  if (select count(*) from public.profiles where email like '%@bonfree.invalid' and membership_id ~ '^BFH-[A-Z0-9]{6}$') <> 4 then
    raise exception 'FAIL: sign-up trigger did not create 4 profiles with membership IDs';
  end if;
  raise notice 'PASS: sign-up trigger creates profiles with unique membership IDs';
end $$;

-- Duplicate mobile number must be rejected at sign-up
do $$ begin
  begin
    insert into auth.users (id, email, raw_user_meta_data, aud, role)
    values ('00000000-0000-4000-8000-0000000000ee', 'dupe@bonfree.invalid', '{"full_name":"Dupe","phone":"+44 0000 000903"}', 'authenticated', 'authenticated');
    raise exception 'FAIL: duplicate phone accepted';
  exception when unique_violation then
    raise notice 'PASS: duplicate mobile number rejected';
  end;
end $$;

select public.promote_to_admin('admin.test@bonfree.invalid');

-- Isolated test programme + rewards (real ones are restored by the rollback)
update public.loyalty_programmes set is_active = false;
update public.campaigns set is_active = false;
insert into public.loyalty_programmes (id, name, stamps_required, min_purchase_amount, stamps_per_purchase, max_stamps_per_transaction, cooldown_minutes, is_active)
values ('00000000-0000-4000-8000-0000000000f1', 'Test Programme', 10, 20, 1, 3, 0, true);
insert into public.rewards (id, programme_id, title, reward_type, value, required_stamps, validity_days) values
  ('00000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-0000000000f1', 'Test 5-stamp', 'percentage_discount', 10, 5, 30),
  ('00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000f1', 'Test 10-stamp', 'percentage_discount', 15, 10, 30);
insert into public.surveys (id, title, is_active) values ('00000000-0000-4000-8000-0000000000b1', 'Test survey', true);
insert into public.survey_questions (id, survey_id, position, question_text, question_type, options, is_required) values
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b1', 0, 'Rate us', 'rating', '[]', true),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b1', 1, 'Pick one', 'multiple_choice', '["A","B"]', true);

-- =============================== AS ADMIN ===================================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

select public.admin_set_staff('staff.test@bonfree.invalid', 'staff', array['award_stamps','process_redemptions','view_customers'], 'Till');

do $$ begin
  if (public.my_access() ->> 'role') <> 'admin' then raise exception 'FAIL: admin access'; end if;
  perform public.report('daily_registrations', null, null);
  raise notice 'PASS: admin can run reports';
end $$;

-- =============================== AS CUSTOMER C ==============================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);

do $$ declare n int; begin
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL: customer can see % profiles (expected only own)', n; end if;
  raise notice 'PASS: customer sees only their own profile';
  select count(*) into n from public.audit_logs;
  if n <> 0 then raise exception 'FAIL: customer can read audit logs'; end if;
  raise notice 'PASS: customer cannot read audit logs';
end $$;

do $$ begin
  begin
    perform public.award_stamps('00000000-0000-4000-8000-00000000000c', 'SELF-1', 100, null);
    raise exception 'FAIL: customer awarded their own stamps';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: customer cannot call award_stamps (%)', sqlerrm;
  end;
  begin
    insert into public.stamp_transactions (customer_id, purchase_reference, purchase_amount, stamps_awarded)
    values ('00000000-0000-4000-8000-00000000000c', 'HACK', 1, 50);
    raise exception 'FAIL: customer inserted a stamp transaction';
  exception when insufficient_privilege then raise notice 'PASS: customer cannot insert stamp transactions';
  end;
  begin
    insert into public.loyalty_cards (customer_id, programme_id, stamps_required, stamps_collected)
    values ('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-0000000000f1', 10, 9);
    raise exception 'FAIL: customer created a loyalty card';
  exception when insufficient_privilege then raise notice 'PASS: customer cannot create/modify loyalty cards';
  end;
  begin
    update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-00000000000c';
    raise exception 'FAIL: customer changed own role';
  exception when insufficient_privilege then raise notice 'PASS: customer cannot change their role';
  end;
  begin
    insert into public.customer_rewards (customer_id, reward_id, issue_key, voucher_code)
    values ('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-0000000000aa', 'hack', 'HACK-0001');
    raise exception 'FAIL: customer issued themselves a reward';
  exception when insufficient_privilege then raise notice 'PASS: customer cannot issue rewards';
  end;
  begin
    perform public.report('daily_registrations', null, null);
    raise exception 'FAIL: customer ran a report';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: customer cannot run reports';
  end;
end $$;

-- Customer may edit allowed fields; birthday only once
update public.profiles set full_name = 'Customer  Cee ', date_of_birth = '1990-05-01' where id = '00000000-0000-4000-8000-00000000000c';
do $$ begin
  if (select full_name from public.profiles where id = auth.uid()) <> 'Customer Cee' then raise exception 'FAIL: name not normalised'; end if;
  raise notice 'PASS: customer can update their own name/birthday';
  begin
    update public.profiles set date_of_birth = '1990-06-01' where id = auth.uid();
    raise exception 'FAIL: birthday changed twice';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: birthday is locked after first set';
  end;
end $$;

-- =============================== AS STAFF B =================================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$ declare r jsonb; n int; begin
  r := public.award_stamps('00000000-0000-4000-8000-00000000000c', 'zztest-1', 50, null);
  if (r ->> 'stamps_awarded')::int <> 1 or (r -> 'card' ->> 'stamps_collected')::int <> 1 then raise exception 'FAIL: first award wrong: %', r; end if;
  raise notice 'PASS: staff awards 1 stamp for a qualifying purchase (server-calculated)';

  begin
    perform public.award_stamps('00000000-0000-4000-8000-00000000000d', 'ZZTEST-1', 80, null);
    raise exception 'FAIL: duplicate receipt accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: duplicate receipt rejected (%)', sqlerrm;
  end;

  r := public.award_stamps('00000000-0000-4000-8000-00000000000c', 'ZZTEST-LOW', 10, null);
  if r ->> 'status' <> 'not_qualified' then raise exception 'FAIL: below-minimum purchase earned stamps'; end if;
  raise notice 'PASS: purchase below minimum is recorded without stamps';

  begin
    perform public.award_stamps('00000000-0000-4000-8000-00000000000b', 'ZZTEST-STAFF', 100, null);
    raise exception 'FAIL: staff awarded stamps to themselves';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: staff cannot award stamps to a staff account';
  end;

  for i in 2..5 loop
    perform public.award_stamps('00000000-0000-4000-8000-00000000000c', 'ZZTEST-' || i, 30, null);
  end loop;
  select count(*) into n from public.customer_rewards where customer_id = '00000000-0000-4000-8000-00000000000c';
  if n <> 1 then raise exception 'FAIL: expected 5-stamp reward to unlock, found % rewards', n; end if;
  raise notice 'PASS: reward unlocks automatically at 5 stamps';

  begin
    insert into public.rewards (title, reward_type) values ('Staff-made', 'special_offer');
    raise exception 'FAIL: staff without manage_rewards created a reward';
  exception when insufficient_privilege then raise notice 'PASS: RLS blocks staff without permission from creating rewards';
  end;

  begin
    perform public.report('daily_registrations', null, null);
    raise exception 'FAIL: staff without view_reports ran a report';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: permission view_reports enforced';
  end;
end $$;

-- Cooldown (set by postgres, then retest as staff)
reset role;
update public.loyalty_programmes set cooldown_minutes = 60, stamps_per_purchase = 3 where id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;
do $$ begin
  begin
    perform public.award_stamps('00000000-0000-4000-8000-00000000000c', 'ZZTEST-COOL', 50, null);
    raise exception 'FAIL: cooldown not enforced';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: cooldown blocks repeat awards (%)', sqlerrm;
  end;
end $$;
reset role;
update public.loyalty_programmes set cooldown_minutes = 0 where id = '00000000-0000-4000-8000-0000000000f1';
set local role authenticated;

do $$ declare r jsonb; n int; begin
  r := public.award_stamps('00000000-0000-4000-8000-00000000000c', 'ZZTEST-6', 50, null);  -- 5 → 8
  if (r -> 'card' ->> 'stamps_collected')::int <> 8 then raise exception 'FAIL: expected 8 stamps, got %', r; end if;
  r := public.award_stamps('00000000-0000-4000-8000-00000000000c', 'ZZTEST-7', 50, null);  -- 8 → 10 (complete) + 1 overflow
  if (r ->> 'cards_completed')::int <> 1 or (r -> 'card' ->> 'stamps_collected')::int <> 1 or (r -> 'card' ->> 'status') <> 'active' then
    raise exception 'FAIL: card completion/overflow wrong: %', r;
  end if;
  select count(*) into n from public.customer_rewards where customer_id = '00000000-0000-4000-8000-00000000000c';
  if n <> 2 then raise exception 'FAIL: expected 2 rewards after completing the card, found %', n; end if;
  raise notice 'PASS: card completes, 10-stamp reward unlocks, extra stamp carries to a new card';
end $$;

-- =============================== REDEMPTION =================================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);
do $$ declare v uuid; begin
  select id into v from public.customer_rewards where customer_id = auth.uid() and reward_id = '00000000-0000-4000-8000-0000000000a5';
  perform public.request_redemption(v);
  begin
    perform public.complete_redemption(v, null, null);
    raise exception 'FAIL: customer completed their own redemption';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: customer can request but not complete a redemption';
  end;
end $$;

-- Capture C's voucher id with RLS bypassed, then try to use it as customer D.
reset role;
select set_config('test.c_voucher', (select id::text from public.customer_rewards
   where customer_id = '00000000-0000-4000-8000-00000000000c' and reward_id = '00000000-0000-4000-8000-0000000000aa'), true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000d","role":"authenticated"}', true);
set local role authenticated;
do $$ declare v uuid; begin
  select id into v from public.customer_rewards where reward_id = '00000000-0000-4000-8000-0000000000aa' limit 1;
  if v is not null then raise exception 'FAIL: customer D can see customer C''s vouchers'; end if;
  begin
    perform public.request_redemption(current_setting('test.c_voucher')::uuid);
    raise exception 'FAIL: customer redeemed someone else''s voucher';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  raise notice 'PASS: customers cannot see or redeem other customers'' vouchers';
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $$ declare v uuid; begin
  select id into v from public.customer_rewards where reward_id = '00000000-0000-4000-8000-0000000000a5'
    and customer_id = '00000000-0000-4000-8000-00000000000c';
  perform public.complete_redemption(v, 'ZZTEST-RED-1', null);
  begin
    perform public.complete_redemption(v, null, null);
    raise exception 'FAIL: voucher redeemed twice';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: voucher can only be redeemed once (%)', sqlerrm;
  end;
end $$;

-- =============================== SURVEYS ====================================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.submit_survey_response('00000000-0000-4000-8000-0000000000b1', '{"00000000-0000-4000-8000-0000000000b2": 9}');
    raise exception 'FAIL: invalid rating accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: invalid survey answers rejected';
  end;
  perform public.submit_survey_response('00000000-0000-4000-8000-0000000000b1',
    '{"00000000-0000-4000-8000-0000000000b2": 5, "00000000-0000-4000-8000-0000000000b3": "B"}');
  begin
    perform public.submit_survey_response('00000000-0000-4000-8000-0000000000b1',
      '{"00000000-0000-4000-8000-0000000000b2": 4, "00000000-0000-4000-8000-0000000000b3": "A"}');
    raise exception 'FAIL: survey answered twice';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    raise notice 'PASS: one survey response per customer';
  end;
end $$;

-- =============================== ANONYMOUS ==================================
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anonymous user can read profiles';
  exception when insufficient_privilege then raise notice 'PASS: anonymous visitors cannot read profiles';
  end;
  if public.is_phone_available('+440000000903') then raise exception 'FAIL: phone check'; end if;
  raise notice 'PASS: anonymous phone-availability check works';
end $$;

reset role;
do $$ begin raise notice '✅ ALL TESTS PASSED — rolling back test data.'; end $$;
rollback;
