-- =============================================================================
--  BONFREE-HUB v2 — Phone-based digital stamp card: security & logic tests
-- -----------------------------------------------------------------------------
--  Run in Supabase → SQL Editor AFTER schema.sql and seed.sql.
--  Runs in ONE transaction that is ROLLED BACK at the end (no data left behind).
--  Each check prints "PASS: …". Any failure stops with an error "FAIL: …".
--  If it fails part-way, run:  rollback;  before running it again.
-- =============================================================================
begin;

-- ---------- Setup (as the SQL editor owner) ----------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'v2.admin@bonfree.invalid', '{"full_name":"V2 Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b1', 'v2.staff@bonfree.invalid', '{"full_name":"V2 Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000b2', 'v2.viewer@bonfree.invalid', '{"full_name":"V2 Viewer"}', 'authenticated', 'authenticated');
select public.promote_to_admin('v2.admin@bonfree.invalid');
update public.profiles set role = 'staff' where email in ('v2.staff@bonfree.invalid', 'v2.viewer@bonfree.invalid');
insert into public.staff (profile_id, permissions, is_active) values
  ('00000000-0000-4000-8000-0000000000b1', array['award_stamps','process_redemptions','view_customers'], true),
  ('00000000-0000-4000-8000-0000000000b2', array['view_reports'], true)
on conflict (profile_id) do update set permissions = excluded.permissions, is_active = true;

-- A test programme: 10 stamps, no minimum, no cooldown; rewards at 5 and 10.
update public.loyalty_programmes set is_active = false where is_active;
insert into public.loyalty_programmes (id, name, stamps_required, min_purchase_amount, stamps_per_purchase,
                                       max_stamps_per_transaction, cooldown_minutes, is_active)
values ('00000000-0000-4000-8000-0000000000f1', 'V2 Test Club', 10, 0, 1, 10, 0, true);
insert into public.rewards (programme_id, title, reward_type, value, required_stamps, validity_days) values
  ('00000000-0000-4000-8000-0000000000f1', 'V2 Halfway', 'percentage_discount', 10, 5, 30),
  ('00000000-0000-4000-8000-0000000000f1', 'V2 Free Tee', 'free_product', null, 10, 30);
insert into public.catalog_items (kind, title, is_published) values ('drop', 'V2 Published drop', true), ('drop', 'V2 Hidden drop', false);
insert into public.campaigns (title, campaign_type, audience, starts_at, ends_at) values
  ('V2 Public offer', 'promotion', 'public', now() - interval '1 hour', now() + interval '1 day'),
  ('V2 Members offer', 'promotion', 'members', now() - interval '1 hour', now() + interval '1 day');

-- ---------- Anonymous visitor (the customer's phone) --------------------------
set local role anon;

do $$ begin
  begin
    perform public.card_open('12345', null, null, 'qr');
    raise exception 'FAIL: invalid phone accepted';
  exception when others then
    if sqlerrm not like '%valid 10-digit%' then raise; end if;
    raise notice 'PASS: invalid mobile number rejected';
  end;
end $$;

do $$
declare r jsonb;
begin
  r := public.card_open('98765 43210', null, 'Test iPhone', 'qr');
  if r ->> 'status' <> 'created' or (r ->> 'device_token') !~ '^bfd_[0-9a-f]{64}$' then raise exception 'FAIL: new card not created: %', r; end if;
  if (r #>> '{card,card,stamps_collected}')::int <> 0 or (r #>> '{card,card,stamps_required}')::int <> 10 then raise exception 'FAIL: new card shape %', r -> 'card'; end if;
  if r #>> '{card,masked_phone}' <> '+91 ••••• •3210' then raise exception 'FAIL: masking %', r #>> '{card,masked_phone}'; end if;
  if r::text like '%9876543210%' then raise exception 'FAIL: full phone number exposed to the customer payload'; end if;
  if jsonb_array_length(r #> '{card,offers}') <> 2 then raise exception 'FAIL: member card should list public + members offers'; end if;
  perform set_config('test.token', r ->> 'device_token', true);
  perform set_config('test.qr', r #>> '{card,qr_payload}', true);
  raise notice 'PASS: first visit creates a card and trusts this device (masked number, no personal data)';
end $$;

do $$
declare r jsonb;
begin
  r := public.card_open('+91-98765-43210', current_setting('test.token'), null, 'qr');
  if r ->> 'status' <> 'ok' then raise exception 'FAIL: returning trusted device not recognised: %', r; end if;
  raise notice 'PASS: returning customer on trusted device gets the same card (number formats normalised)';
end $$;

do $$
declare r jsonb;
begin
  r := public.card_open('09876543210', null, 'Other phone', 'web');
  if r ->> 'status' <> 'verify_required' or (r ->> 'link_code') !~ '^[0-9]{6}$' then raise exception 'FAIL: new device not challenged: %', r; end if;
  if r ? 'card' then raise exception 'FAIL: card data leaked to an unverified device'; end if;
  perform set_config('test.pending', r ->> 'device_token', true);
  perform set_config('test.code', r ->> 'link_code', true);
  if public.card_link_status(r ->> 'device_token') ->> 'status' <> 'pending' then raise exception 'FAIL: link status not pending'; end if;
  raise notice 'PASS: known number on a new device requires in-store confirmation and reveals no card data';
end $$;

do $$ begin
  begin
    perform public.card_get('bfd_' || repeat('0', 64));
    raise exception 'FAIL: fake token accepted';
  exception when others then
    if sqlerrm not like '%mobile number%' then raise; end if;
  end;
  begin
    perform public.card_get(current_setting('test.pending'));
    raise exception 'FAIL: pending device could open the card';
  exception when others then
    if sqlerrm not like '%mobile number%' then raise; end if;
  end;
  raise notice 'PASS: fake and unapproved device tokens cannot open a card';
end $$;

do $$ begin
  begin perform 1 from public.customer_devices limit 1; raise exception 'FAIL: anon read customer_devices';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.feedback limit 1; raise exception 'FAIL: anon read feedback';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.qr_scans limit 1; raise exception 'FAIL: anon read qr_scans';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.profiles limit 1; raise exception 'FAIL: anon read profiles';
  exception when insufficient_privilege then null; end;
  begin perform public.award_stamps('00000000-0000-4000-8000-0000000000b1', 'X1', 100, null); raise exception 'FAIL: anon award';
  exception when insufficient_privilege then null; end;
  begin perform public.staff_approve_device('00000000-0000-4000-8000-0000000000b1', '123456', false); raise exception 'FAIL: anon approve';
  exception when insufficient_privilege then null; end;
  begin perform public.lookup_customer('9876543210'); raise exception 'FAIL: anon lookup';
  exception when insufficient_privilege then null; end;
  begin perform public.complete_redemption('00000000-0000-4000-8000-0000000000b1', null, null); raise exception 'FAIL: anon redeem';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: anonymous visitors cannot read private tables, award stamps, approve devices, look up or redeem';
end $$;

do $$ begin
  if (select count(*) from public.catalog_items where title like 'V2 %') <> 1 then raise exception 'FAIL: unpublished catalog item visible'; end if;
  if (select count(*) from public.campaigns where title like 'V2 %') <> 1 then raise exception 'FAIL: members-only offer visible publicly'; end if;
  if public.public_programme() ->> 'name' <> 'V2 Test Club' then raise exception 'FAIL: public programme'; end if;
  raise notice 'PASS: public site sees only published drops, public offers and the active programme';
end $$;

do $$
declare r jsonb;
begin
  begin
    perform public.submit_feedback(6, 'x', 'web', null);
    raise exception 'FAIL: rating 6 accepted';
  exception when others then if sqlerrm not like '%1 to 5%' then raise; end if;
  end;
  r := public.submit_feedback(2, 'Music too loud', 'qr', 'client-abc-123');
  if r ->> 'status' <> 'received' then raise exception 'FAIL: feedback'; end if;
  r := public.submit_feedback(5, null, 'qr', 'client-abc-124');
  if r ->> 'status' <> 'received' then raise exception 'FAIL: feedback 5'; end if;
  raise notice 'PASS: feedback accepted for any rating (no review gating), invalid rating rejected';
end $$;

do $$ begin
  if (public.log_qr_scan('counter', 'visitor-0001')) ->> 'counted' <> 'true' then raise exception 'FAIL: scan not counted'; end if;
  if (public.log_qr_scan('counter', 'visitor-0001')) ->> 'counted' <> 'false' then raise exception 'FAIL: duplicate scan counted'; end if;
  if (public.log_qr_scan('bag', 'visitor-0001')) ->> 'counted' <> 'true' then raise exception 'FAIL: other source'; end if;
  raise notice 'PASS: store QR scans are counted once per visitor per source (and never award stamps)';
end $$;

-- ---------- Staff at the counter ---------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;

do $$
declare r jsonb; v_id uuid;
begin
  r := public.lookup_customer(current_setting('test.qr'));
  if jsonb_array_length(r) <> 1 then raise exception 'FAIL: QR lookup %', r; end if;
  v_id := (r -> 0 ->> 'id')::uuid;
  perform set_config('test.cust', v_id::text, true);
  if jsonb_array_length(r -> 0 -> 'pending_devices') <> 1 then raise exception 'FAIL: pending device not shown to staff'; end if;
  if (r -> 0)::text like '%' || current_setting('test.code') || '%' then raise exception 'FAIL: link code exposed to staff lookup'; end if;
  if (public.lookup_customer('3210') -> 0 ->> 'id')::uuid <> v_id then raise exception 'FAIL: last-4 search'; end if;
  if (public.lookup_customer('+919876543210') -> 0 ->> 'id')::uuid <> v_id then raise exception 'FAIL: full number search'; end if;
  if (select count(*) from public.admin_customers where id = v_id) <> 1 then raise exception 'FAIL: staff cannot read admin_customers'; end if;
  begin
    perform token_hash from public.customer_devices limit 1;
    raise exception 'FAIL: staff can read device token hashes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform link_code from public.customer_devices limit 1;
    raise exception 'FAIL: staff can read link codes';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: staff find the card by QR, full number or last 4 digits; device secrets stay hidden';
end $$;

do $$
declare r jsonb; wrong text;
begin
  wrong := case when current_setting('test.code') = '000000' then '111111' else '000000' end;
  r := public.staff_approve_device(current_setting('test.cust')::uuid, wrong, false);
  if r ->> 'status' <> 'invalid_code' then raise exception 'FAIL: wrong code approved'; end if;
  r := public.staff_approve_device(current_setting('test.cust')::uuid, current_setting('test.code'), false);
  if r ->> 'status' <> 'approved' then raise exception 'FAIL: approval %', r; end if;
  raise notice 'PASS: staff approve a new device only with the correct 6-digit code';
end $$;

do $$
declare r jsonb; i int;
begin
  r := public.award_stamps(current_setting('test.cust')::uuid, 'V2-INV-1', 1499, null);
  if (r ->> 'stamps_awarded')::int <> 1 then raise exception 'FAIL: award %', r; end if;
  begin
    perform public.award_stamps(current_setting('test.cust')::uuid, 'v2-inv-1', 1499, null);
    raise exception 'FAIL: duplicate receipt accepted';
  exception when others then if sqlerrm not like '%already been recorded%' then raise; end if;
  end;
  for i in 2..5 loop
    r := public.award_stamps(current_setting('test.cust')::uuid, 'V2-INV-' || i, 999, null);
  end loop;
  if jsonb_array_length(r -> 'rewards_unlocked') <> 1 then raise exception 'FAIL: 5-stamp reward not unlocked %', r; end if;
  raise notice 'PASS: stamps awarded per receipt, duplicate receipt refused, milestone reward unlocked';
end $$;

-- ---------- Back on the customer's phones ------------------------------------
reset role;
set local role anon;

do $$
declare r jsonb; s jsonb;
begin
  s := public.card_link_status(current_setting('test.pending'));
  if s ->> 'status' <> 'ok' then raise exception 'FAIL: approved device not active: %', s; end if;
  r := public.card_get(current_setting('test.token'));
  if (r #>> '{card,card,stamps_collected}')::int <> 5 then raise exception 'FAIL: stamps not shown %', r #> '{card,card}'; end if;
  if jsonb_array_length(r #> '{card,rewards}') <> 1 or (r #>> '{card,rewards,0,voucher_code}') is null then raise exception 'FAIL: reward missing'; end if;
  if jsonb_array_length(r #> '{card,stamp_history}') <> 5 then raise exception 'FAIL: history'; end if;
  if r::text like '%V2 Staff%' then raise exception 'FAIL: staff name leaked to customer'; end if;
  perform set_config('test.voucher', r #>> '{card,rewards,0,id}', true);
  raise notice 'PASS: both trusted devices show 5 stamps, the unlocked reward and stamp history';
end $$;

do $$
declare r jsonb;
begin
  r := public.card_rotate_qr(current_setting('test.token'));
  if r ->> 'qr_payload' = current_setting('test.qr') then raise exception 'FAIL: QR not rotated'; end if;
  perform set_config('test.newqr', r ->> 'qr_payload', true);
  raise notice 'PASS: customer can regenerate their membership QR';
end $$;

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;

do $$
declare r jsonb;
begin
  begin
    perform public.lookup_customer(current_setting('test.qr'));
    raise exception 'FAIL: old QR still works';
  exception when others then if sqlerrm not like '%not valid any more%' then raise; end if;
  end;
  if jsonb_array_length(public.lookup_customer(current_setting('test.newqr'))) <> 1 then raise exception 'FAIL: new QR'; end if;
  r := public.complete_redemption(current_setting('test.voucher')::uuid, 'V2-INV-6', null);
  if r ->> 'status' <> 'redeemed' then raise exception 'FAIL: redeem'; end if;
  begin
    perform public.complete_redemption(current_setting('test.voucher')::uuid, null, null);
    raise exception 'FAIL: double redemption';
  exception when others then if sqlerrm not like '%already redeemed%' then raise; end if;
  end;
  raise notice 'PASS: old QR screenshots stop working; reward redeemed once only';
end $$;

do $$
declare r jsonb;
begin
  r := public.staff_create_customer('9123456789');
  if r ->> 'status' <> 'created' then raise exception 'FAIL: staff create %', r; end if;
  r := public.staff_create_customer('+91 91234 56789');
  if r ->> 'status' <> 'exists' then raise exception 'FAIL: duplicate card created %', r; end if;
  begin
    perform public.report2('qr_scans', null, null);
    raise exception 'FAIL: staff without view_reports ran report';
  exception when others then if sqlerrm not like '%permission%' then raise; end if;
  end;
  begin
    perform 1 from public.feedback limit 1;
    if exists (select 1 from public.feedback) then raise exception 'FAIL: staff without view_feedback read feedback'; end if;
  end;
  raise notice 'PASS: staff create walk-in cards without duplicates; reports & feedback need permissions';
end $$;

-- ---------- Admin ------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

do $$
declare o jsonb; k text;
begin
  o := public.admin_overview();
  foreach k in array array['total_customers','stamps_issued','completed_cards','rewards_unlocked','rewards_redeemed',
                           'qr_scans_total','feedback_count','feedback_avg','trusted_devices','growth','scan_sources'] loop
    if not o ? k then raise exception 'FAIL: overview missing %', k; end if;
  end loop;
  if (o ->> 'qr_scans_total')::int < 2 or (o ->> 'feedback_count')::int < 2 then raise exception 'FAIL: overview numbers %', o; end if;
  foreach k in array array['qr_scans','qr_sources','engagement','feedback_summary','customers_export','transactions_export',
                           'redemptions_export','feedback_export','audit_export','top_customers','stamps_awarded'] loop
    if jsonb_typeof(public.report2(k, current_date - 7, current_date)) <> 'array' then raise exception 'FAIL: report %', k; end if;
  end loop;
  if (select count(*) from public.feedback) < 2 then raise exception 'FAIL: admin cannot read feedback'; end if;
  update public.feedback set status = 'reviewed' where comment = 'Music too loud';
  if (select reviewed_by from public.feedback where comment = 'Music too loud') <> '00000000-0000-4000-8000-0000000000a1' then
    raise exception 'FAIL: reviewed_by not set';
  end if;
  update public.app_settings set google_review_url = 'https://g.page/r/example-store/review',
         maps_url = 'https://maps.google.com/?q=BONFREE', instagram_url = 'https://www.instagram.com/bonfree.hub',
         whatsapp_number = '+919820000000', tagline = 'Streetwear. Rewarded.' where id = 1;
  insert into public.catalog_items (kind, title) values ('collection', 'V2 Admin collection');
  insert into public.site_content (key, value) values ('v2-test', '{"a":1}');
  raise notice 'PASS: admin overview, all reports & exports, feedback review and content management work';
end $$;

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    insert into public.catalog_items (kind, title) values ('drop', 'Staff drop');
    raise exception 'FAIL: staff without manage_content edited the catalogue';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: content editing needs the manage_content permission';
end $$;

-- ---------- Rate limiting ----------------------------------------------------
reset role;
set local role anon;
do $$
declare i int;
begin
  for i in 1..20 loop
    perform public.card_open('9988776655', null, null, 'qr');
  end loop;
  raise exception 'FAIL: no rate limit on repeated card opening';
exception when others then
  if sqlerrm not like '%Too many attempts%' then raise; end if;
  raise notice 'PASS: repeated card requests for one number are rate limited';
end $$;

do $$ begin
  perform public.card_forget(current_setting('test.token'));
  begin
    perform public.card_get(current_setting('test.token'));
    raise exception 'FAIL: forgotten device still works';
  exception when others then if sqlerrm not like '%mobile number%' then raise; end if;
  end;
  raise notice 'PASS: "use another number" signs this device out';
end $$;

reset role;
do $$ begin
  if (select count(*) from public.profiles where phone = '+919876543210') <> 1 then raise exception 'FAIL: duplicate card rows'; end if;
  raise notice '✅ ALL V2 TESTS PASSED — rolling back test data.';
end $$;
rollback;
