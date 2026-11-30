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

-- -----------------------------------------------------------------------------
-- v2 website starter content (only inserted if empty — edit everything in
-- Admin → Website Content). Photos are stored in /assets/images.
-- -----------------------------------------------------------------------------
insert into public.site_content (key, value) values
  ('home', jsonb_build_object(
     'kicker', 'Streetwear · Store loyalty',
     'title', 'Born free. Dressed loud.',
     'subtitle', 'Oversized tees, heavyweight hoodies and cargos that move with you. Scan, collect stamps on every visit and unlock rewards in store.',
     'card_cta', 'Open my stamp card')),
  ('about', jsonb_build_object(
     'title', 'Made for the streets we grew up on.',
     'body', 'BONFREE is a neighbourhood streetwear store. We pick oversized fits, bold graphics and everyday staples that feel as good as they look — and we reward the people who keep coming back.',
     'body2', 'No app, no account, no password. Your mobile number is your loyalty card. Shop in store, collect stamps and unlock rewards — that''s it.')),
  ('announcement', jsonb_build_object('text', 'Scan the QR at the counter · collect stamps · unlock rewards', 'active', true))
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from public.catalog_items) then
    raise notice 'Catalogue already has items — starter catalogue skipped.';
    return;
  end if;
  insert into public.catalog_items (kind, title, subtitle, category, image_url, badge, sort_order) values
    ('drop', 'Bone Hand Oversized Tee', 'Heavyweight cotton · boxy fit', 'T-Shirts', 'assets/images/tee-skeleton.jpg', 'New drop', 1),
    ('drop', 'Core Grey Hoodie', 'Brushed fleece · dropped shoulder', 'Hoodies', 'assets/images/hoodie-grey.jpg', 'Restocked', 2),
    ('drop', 'Utility Cargo', 'Six pockets · tapered ankle', 'Cargos', 'assets/images/cargo.jpg', 'Limited', 3),
    ('drop', 'Graphic Tee — Original', 'Front print · relaxed fit', 'T-Shirts', 'assets/images/tee-graphic.jpg', 'New drop', 4),
    ('collection', 'Oversized Tees', 'Boxy, heavyweight, made to layer', 'T-Shirts', 'assets/images/tee-white.jpg', null, 1),
    ('collection', 'Hoodies & Sweats', 'Brushed fleece for every season', 'Hoodies', 'assets/images/street-wall.jpg', null, 2),
    ('collection', 'Cargos & Bottoms', 'Utility pockets, easy fits', 'Cargos', 'assets/images/street-yellow.jpg', null, 3),
    ('collection', 'Jackets & Layers', 'Denim, utility and bomber layers', 'Jackets', 'assets/images/denim-jacket.jpg', null, 4);
end $$;
