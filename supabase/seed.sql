-- =============================================================================
--  BONFREE-HUB — Starter configuration (run AFTER schema.sql)
-- -----------------------------------------------------------------------------
--  Creates a sensible default loyalty programme and rewards so the system works
--  immediately. These are REAL settings (not fake customers) — edit them any
--  time in Admin → Loyalty Programmes / Rewards.
--  Safe to re-run: it only inserts if no programme exists yet.
-- =============================================================================

-- Store defaults: India (INR, Asia/Kolkata). Change any time in Admin → Settings.
update public.app_settings set currency = 'INR', timezone = 'Asia/Kolkata' where id = 1;

do $$
declare v_prog uuid;
begin
  if exists (select 1 from public.loyalty_programmes) then
    raise notice 'Programmes already exist — seed skipped.';
    return;
  end if;

  insert into public.loyalty_programmes
    (name, description, reward_description, stamps_required, min_purchase_amount,
     stamps_per_purchase, max_stamps_per_transaction, cooldown_minutes, is_active)
  values
    ('Signature Club',
     'Collect one stamp for every qualifying purchase. Complete your card to unlock our signature reward.',
     '15% off your next full-price purchase',
     10, 1000.00, 1, 3, 30, true)
  returning id into v_prog;

  insert into public.rewards (programme_id, title, description, reward_type, value, required_stamps, validity_days)
  values
    (v_prog, '10% Member Voucher', '10% off any single purchase. Halfway reward on your Signature Club card.', 'percentage_discount', 10, 5, 60),
    (v_prog, '15% Off Full-Price', '15% off your next full-price purchase. Unlocks when your card is complete.', 'percentage_discount', 15, 10, 90);

  insert into public.rewards (programme_id, title, description, reward_type, value, required_stamps, validity_days)
  values
    (null, 'Birthday Treat', '20% off one item during your birthday month.', 'birthday', 20, null, 31);
end $$;

-- -----------------------------------------------------------------------------
-- FIRST ADMIN (do this once, after you register on the website):
--   select public.promote_to_admin('your-email@example.com');
-- -----------------------------------------------------------------------------
