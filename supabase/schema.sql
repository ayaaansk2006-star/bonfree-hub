-- =============================================================================
--  BONFREE-HUB — Database schema, security (RLS) and server-side functions
-- -----------------------------------------------------------------------------
--  HOW TO INSTALL
--    Supabase Dashboard → SQL Editor → New query → paste this whole file → Run.
--    Then run supabase/seed.sql the same way.
--    The file is safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE).
--
--  SECURITY MODEL (read this once)
--    • Customers can only READ their own rows. They can UPDATE only their own
--      name / mobile / birthday / marketing preference (column-level grants).
--    • Nobody can INSERT/UPDATE/DELETE stamps, cards, purchases, vouchers or
--      redemptions directly through the API. Those tables are changed ONLY by
--      the SECURITY DEFINER functions below, which check permissions, lock
--      rows and run inside a single database transaction.
--    • Roles: customer | staff | admin. Staff get fine-grained permissions
--      (public.staff.permissions). Admins have every permission.
--    • Every sensitive action is written to audit_logs.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. HELPERS THAT DON'T TOUCH TABLES
-- -----------------------------------------------------------------------------

-- Raise an application error. `hint` carries a machine-readable code the
-- frontend can use; `message` is shown to the user.
create or replace function public._fail(p_code text, p_message text)
returns void language plpgsql as $$
begin
  raise exception using message = p_message, hint = p_code, errcode = 'P0001';
end $$;

-- Keep digits and an optional leading "+". Returns NULL for empty input.
create or replace function public.normalize_phone(p text)
returns text language sql immutable as $$
  select case
    when p is null or regexp_replace(p, '[^0-9]', '', 'g') = '' then null
    else (case when btrim(p) like '+%' then '+' else '' end) || regexp_replace(p, '[^0-9]', '', 'g')
  end
$$;

-- Random code from an unambiguous alphabet (no 0/O, 1/I). Uses
-- gen_random_uuid() (cryptographically random) as the entropy source.
create or replace function public.random_code(p_len int)
returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 chars
  bytes bytea := decode(md5(gen_random_uuid()::text || clock_timestamp()::text), 'hex');
  result text := '';
begin
  if p_len < 1 or p_len > 16 then
    raise exception 'random_code length must be 1..16';
  end if;
  for i in 0 .. p_len - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

-- Store-wide settings (exactly one row, id = 1). Publicly readable.
create table if not exists public.app_settings (
  id             int primary key default 1 check (id = 1),
  store_name     text not null default 'BONFREE-HUB' check (char_length(store_name) between 2 and 60),
  currency       text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  timezone       text not null default 'UTC',
  contact_email  text check (contact_email is null or contact_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  contact_phone  text check (contact_phone is null or char_length(contact_phone) <= 30),
  address        text check (address is null or char_length(address) <= 200),
  opening_hours  text check (opening_hours is null or char_length(opening_hours) <= 120),
  updated_at     timestamptz not null default now(),
  updated_by     uuid
);

-- One profile per auth user. Created automatically by a trigger on sign-up.
create table if not exists public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  membership_id    text not null unique check (membership_id ~ '^BFH-[A-Z0-9]{6}$'),
  full_name        text not null check (char_length(full_name) between 2 and 80),
  phone            text unique check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  email            text not null unique,
  date_of_birth    date check (date_of_birth is null or date_of_birth > date '1900-01-01'),
  role             text not null default 'customer' check (role in ('customer', 'staff', 'admin')),
  is_active        boolean not null default true,
  marketing_opt_in boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Extra data for staff/admin accounts, including permissions.
create table if not exists public.staff (
  profile_id  uuid primary key references public.profiles(id) on delete cascade,
  job_title   text check (job_title is null or char_length(job_title) <= 60),
  permissions text[] not null default '{}'::text[] check (permissions <@ array[
                'award_stamps', 'process_redemptions', 'view_customers', 'manage_customers',
                'manage_programmes', 'manage_rewards', 'manage_campaigns', 'manage_surveys',
                'view_reports']::text[]),
  is_active   boolean not null default true,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.loyalty_programmes (
  id                         uuid primary key default gen_random_uuid(),
  name                       text not null check (char_length(name) between 2 and 80),
  description                text check (description is null or char_length(description) <= 500),
  reward_description         text check (reward_description is null or char_length(reward_description) <= 200),
  stamps_required            int not null default 10 check (stamps_required between 2 and 30),
  min_purchase_amount        numeric(12,2) not null default 0 check (min_purchase_amount >= 0),
  stamps_per_purchase        int not null default 1 check (stamps_per_purchase between 1 and 10),
  amount_per_stamp           numeric(12,2) check (amount_per_stamp is null or amount_per_stamp > 0),
  max_stamps_per_transaction int not null default 5 check (max_stamps_per_transaction between 1 and 30),
  cooldown_minutes           int not null default 30 check (cooldown_minutes between 0 and 10080),
  min_membership_days        int not null default 0 check (min_membership_days between 0 and 3650),
  valid_from                 timestamptz,
  valid_until                timestamptz,
  is_active                  boolean not null default false,
  created_by                 uuid references public.profiles(id) on delete set null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  check (valid_from is null or valid_until is null or valid_until > valid_from)
);
-- Only ONE programme can be active at a time.
create unique index if not exists loyalty_programmes_one_active on public.loyalty_programmes ((true)) where is_active;

create table if not exists public.loyalty_cards (
  id               uuid primary key default gen_random_uuid(),
  customer_id      uuid not null references public.profiles(id) on delete cascade,
  programme_id     uuid not null references public.loyalty_programmes(id) on delete restrict,
  stamps_collected int not null default 0 check (stamps_collected >= 0),
  stamps_required  int not null check (stamps_required between 2 and 30), -- snapshot when the card is created
  status           text not null default 'active' check (status in ('active', 'completed', 'expired')),
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (stamps_collected <= stamps_required)
);
-- A customer has at most one ACTIVE card per programme.
create unique index if not exists loyalty_cards_one_active on public.loyalty_cards (customer_id, programme_id) where status = 'active';
create index if not exists loyalty_cards_customer_idx on public.loyalty_cards (customer_id, created_at desc);

create table if not exists public.campaigns (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 2 and 100),
  description      text check (description is null or char_length(description) <= 1000),
  campaign_type    text not null default 'promotion' check (campaign_type in ('promotion', 'loyalty_offer', 'announcement')),
  stamp_multiplier numeric(4,2) not null default 1 check (stamp_multiplier between 1 and 5),
  bonus_stamps     int not null default 0 check (bonus_stamps between 0 and 10),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  is_active        boolean not null default true,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists campaigns_window_idx on public.campaigns (starts_at, ends_at) where is_active;

create table if not exists public.purchases (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references public.profiles(id) on delete cascade,
  programme_id       uuid references public.loyalty_programmes(id) on delete set null,
  purchase_reference text not null check (purchase_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{0,63}$'),
  amount             numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  qualified          boolean not null,
  recorded_by        uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now()
);
-- A receipt / invoice number can be recorded ONCE only (duplicate-stamp protection).
create unique index if not exists purchases_reference_unique on public.purchases (purchase_reference);
create index if not exists purchases_customer_idx on public.purchases (customer_id, created_at desc);
create index if not exists purchases_created_idx on public.purchases (created_at desc);

create table if not exists public.stamp_transactions (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references public.profiles(id) on delete cascade,
  card_id            uuid references public.loyalty_cards(id) on delete set null,
  purchase_id        uuid unique references public.purchases(id) on delete cascade, -- one stamp transaction per purchase
  staff_id           uuid references public.profiles(id) on delete set null,
  campaign_id        uuid references public.campaigns(id) on delete set null,
  purchase_reference text not null,
  purchase_amount    numeric(12,2) not null,
  stamps_awarded     int not null check (stamps_awarded > 0),
  status             text not null default 'completed' check (status in ('completed', 'reversed')),
  note               text check (note is null or char_length(note) <= 300),
  reversed_at        timestamptz,
  reversed_by        uuid references public.profiles(id) on delete set null,
  reversal_reason    text check (reversal_reason is null or char_length(reversal_reason) <= 300),
  created_at         timestamptz not null default now()
);
create index if not exists stamp_tx_customer_idx on public.stamp_transactions (customer_id, created_at desc);
create index if not exists stamp_tx_staff_idx on public.stamp_transactions (staff_id, created_at desc);
create index if not exists stamp_tx_created_idx on public.stamp_transactions (created_at desc);

create table if not exists public.rewards (
  id               uuid primary key default gen_random_uuid(),
  programme_id     uuid references public.loyalty_programmes(id) on delete cascade, -- NULL = issued manually / birthday
  title            text not null check (char_length(title) between 2 and 80),
  description      text check (description is null or char_length(description) <= 500),
  reward_type      text not null check (reward_type in ('percentage_discount', 'fixed_discount', 'free_product', 'special_offer', 'birthday')),
  value            numeric(12,2) check (value is null or value >= 0),
  required_stamps  int check (required_stamps is null or required_stamps between 1 and 30),
  validity_days    int not null default 60 check (validity_days between 1 and 3650),
  valid_from       timestamptz,
  valid_until      timestamptz,
  redemption_limit int check (redemption_limit is null or redemption_limit > 0), -- max vouchers issued in total
  is_active        boolean not null default true,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (reward_type <> 'percentage_discount' or (value > 0 and value <= 100)),
  check (programme_id is null or required_stamps is not null),
  check (valid_from is null or valid_until is null or valid_until > valid_from)
);
create index if not exists rewards_programme_idx on public.rewards (programme_id, required_stamps);

create table if not exists public.customer_rewards (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.profiles(id) on delete cascade,
  reward_id    uuid not null references public.rewards(id) on delete restrict,
  card_id      uuid references public.loyalty_cards(id) on delete set null,
  issue_key    text not null, -- e.g. card:<id>, birthday:2026, manual:<uuid>
  voucher_code text not null unique,
  status       text not null default 'unlocked' check (status in ('unlocked', 'redemption_requested', 'redeemed', 'expired', 'cancelled')),
  unlocked_at  timestamptz not null default now(),
  expires_at   timestamptz,
  requested_at timestamptz,
  redeemed_at  timestamptz,
  redeemed_by  uuid references public.profiles(id) on delete set null,
  issued_by    uuid references public.profiles(id) on delete set null,
  note         text check (note is null or char_length(note) <= 300),
  -- The same reward can never be issued twice for the same reason (e.g. the same card).
  unique (customer_id, reward_id, issue_key)
);
create index if not exists customer_rewards_customer_idx on public.customer_rewards (customer_id, unlocked_at desc);
create index if not exists customer_rewards_status_idx on public.customer_rewards (status);

create table if not exists public.redemptions (
  id                 uuid primary key default gen_random_uuid(),
  customer_reward_id uuid not null unique references public.customer_rewards(id) on delete cascade, -- one redemption per voucher
  customer_id        uuid not null references public.profiles(id) on delete cascade,
  reward_id          uuid references public.rewards(id) on delete set null,
  staff_id           uuid references public.profiles(id) on delete set null,
  purchase_reference text check (purchase_reference is null or char_length(purchase_reference) <= 64),
  note               text check (note is null or char_length(note) <= 300),
  created_at         timestamptz not null default now()
);
create index if not exists redemptions_created_idx on public.redemptions (created_at desc);
create index if not exists redemptions_staff_idx on public.redemptions (staff_id, created_at desc);

create table if not exists public.surveys (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  is_active   boolean not null default false,
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create table if not exists public.survey_questions (
  id            uuid primary key default gen_random_uuid(),
  survey_id     uuid not null references public.surveys(id) on delete cascade,
  position      int not null default 0,
  question_text text not null check (char_length(question_text) between 2 and 300),
  question_type text not null check (question_type in ('multiple_choice', 'rating', 'text')),
  options       jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  is_required   boolean not null default true,
  created_at    timestamptz not null default now()
);
create index if not exists survey_questions_survey_idx on public.survey_questions (survey_id, position);

create table if not exists public.survey_responses (
  id          uuid primary key default gen_random_uuid(),
  survey_id   uuid not null references public.surveys(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  answers     jsonb not null check (jsonb_typeof(answers) = 'object'),
  created_at  timestamptz not null default now(),
  unique (survey_id, customer_id) -- one response per customer per survey
);

create table if not exists public.audit_logs (
  id         bigint generated always as identity primary key,
  actor_id   uuid references public.profiles(id) on delete set null,
  action     text not null,
  entity     text,
  entity_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

create index if not exists profiles_created_idx on public.profiles (created_at desc);
create index if not exists profiles_role_idx on public.profiles (role);

-- -----------------------------------------------------------------------------
-- 2. PERMISSION HELPERS (used by RLS policies and functions)
-- -----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

-- Active staff OR admin.
create or replace function public.is_staff_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p left join staff s on s.profile_id = p.id
    where p.id = auth.uid() and p.is_active
      and (p.role = 'admin' or (p.role = 'staff' and coalesce(s.is_active, false)))
  );
$$;

create or replace function public.has_permission(p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p left join staff s on s.profile_id = p.id
    where p.id = auth.uid() and p.is_active
      and (p.role = 'admin'
           or (p.role = 'staff' and coalesce(s.is_active, false) and p_permission = any (s.permissions)))
  );
$$;

-- Everything the frontend needs to know about the signed-in user's access.
create or replace function public.my_access()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'email', p.email, 'role', p.role,
      'is_active', p.is_active,
      'staff_active', case when p.role = 'admin' then true else coalesce(s.is_active, false) end,
      'job_title', s.job_title,
      'permissions', case
        when p.role = 'admin' then to_jsonb(array['award_stamps','process_redemptions','view_customers','manage_customers',
                                                  'manage_programmes','manage_rewards','manage_campaigns','manage_surveys',
                                                  'view_reports','manage_staff','manage_settings'])
        when p.role = 'staff' and coalesce(s.is_active, false) then to_jsonb(s.permissions)
        else '[]'::jsonb end)
    from profiles p left join staff s on s.profile_id = p.id
    where p.id = auth.uid()), '{}'::jsonb);
$$;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, action, entity, entity_id, details)
  values ((select id from profiles where id = auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- -----------------------------------------------------------------------------
-- 3. TRIGGERS
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','staff','loyalty_programmes','loyalty_cards','campaigns','rewards','surveys','app_settings'] loop
    execute format('drop trigger if exists trg_%1$s_updated_at on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- New auth user → profile with a unique membership ID.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name  text;
  v_phone text;
  v_mid   text;
begin
  v_name := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'full_name', ''), '\s+', ' ', 'g'));
  if char_length(v_name) < 2 then
    v_name := initcap(split_part(coalesce(new.email, 'member'), '@', 1));
  end if;
  if char_length(v_name) < 2 then v_name := 'Member'; end if;
  v_name := left(v_name, 80);

  v_phone := public.normalize_phone(new.raw_user_meta_data ->> 'phone');

  loop
    v_mid := 'BFH-' || public.random_code(6);
    exit when not exists (select 1 from profiles where membership_id = v_mid);
  end loop;

  -- If the phone is already used, the UNIQUE constraint makes sign-up fail
  -- (the frontend shows "this mobile number is already linked to a membership").
  insert into profiles (id, membership_id, full_name, phone, email)
  values (new.id, v_mid, v_name, v_phone, lower(new.email));

  insert into audit_logs (actor_id, action, entity, entity_id, details)
  values (new.id, 'customer.registered', 'profiles', new.id::text, jsonb_build_object('membership_id', v_mid));
  return new;
end $$;

-- Created only if missing: dropping triggers on auth.users needs ownership of
-- that table, which the SQL editor role may not have on re-runs.
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass) then
    create trigger on_auth_user_created after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end $$;

-- Keep profiles.email in sync when a user changes their email in Auth.
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update profiles set email = lower(new.email) where id = new.id;
  end if;
  return new;
end $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_email_changed' and tgrelid = 'auth.users'::regclass) then
    create trigger on_auth_user_email_changed after update of email on auth.users
      for each row execute function public.handle_user_email_change();
  end if;
end $$;

-- Profile safety rules that apply to ALL updates (including from the API).
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.phone := public.normalize_phone(new.phone);
  new.full_name := btrim(regexp_replace(new.full_name, '\s+', ' ', 'g'));
  if new.date_of_birth is not null and new.date_of_birth > current_date then
    perform public._fail('INVALID_DOB', 'Date of birth cannot be in the future.');
  end if;
  -- Customers may set their birthday once; afterwards only staff can change it
  -- (prevents repeatedly moving a birthday to farm birthday rewards).
  if old.date_of_birth is not null and new.date_of_birth is distinct from old.date_of_birth
     and auth.uid() is not null and not public.has_permission('manage_customers') then
    perform public._fail('DOB_LOCKED', 'Your date of birth has already been set. Please contact the store to change it.');
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- Generic audit trigger for configuration tables.
create or replace function public.audit_config_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := case when tg_op = 'DELETE' then (to_jsonb(old) ->> 'id') else (to_jsonb(new) ->> 'id') end;
  insert into audit_logs (actor_id, action, entity, entity_id, details)
  values ((select id from profiles where id = auth.uid()),
          lower(tg_table_name) || '.' || lower(tg_op), tg_table_name, v_id,
          case when tg_op = 'DELETE' then jsonb_build_object('old', to_jsonb(old))
               when tg_op = 'UPDATE' then jsonb_build_object('new', to_jsonb(new))
               else jsonb_build_object('new', to_jsonb(new)) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['loyalty_programmes','rewards','campaigns','surveys','app_settings'] loop
    execute format('drop trigger if exists trg_%1$s_audit on public.%1$I', t);
    execute format('create trigger trg_%1$s_audit after insert or update or delete on public.%1$I for each row execute function public.audit_config_change()', t);
  end loop;
end $$;

-- Stamp-based rewards must belong to the programme and fit on its card.
create or replace function public.rewards_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_required int;
begin
  if new.programme_id is not null then
    select stamps_required into v_required from loyalty_programmes where id = new.programme_id;
    if new.required_stamps > v_required then
      perform public._fail('INVALID_REWARD', format('Required stamps (%s) cannot be more than the programme card size (%s).', new.required_stamps, v_required));
    end if;
  end if;
  if new.reward_type = 'birthday' and new.programme_id is not null then
    perform public._fail('INVALID_REWARD', 'Birthday rewards are issued by date, not by stamps. Leave the programme empty.');
  end if;
  return new;
end $$;

drop trigger if exists trg_rewards_guard on public.rewards;
create trigger trg_rewards_guard before insert or update on public.rewards
  for each row execute function public.rewards_guard();

-- Validate timezone names in settings.
create or replace function public.app_settings_guard()
returns trigger language plpgsql as $$
begin
  perform now() at time zone new.timezone; -- errors on an invalid timezone name
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists trg_app_settings_guard on public.app_settings;
create trigger trg_app_settings_guard before insert or update on public.app_settings
  for each row execute function public.app_settings_guard();

-- Who created a config row.
create or replace function public.set_created_by()
returns trigger language plpgsql as $$
begin
  new.created_by := auth.uid();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['loyalty_programmes','rewards','campaigns','surveys'] loop
    execute format('drop trigger if exists trg_%1$s_created_by on public.%1$I', t);
    execute format('create trigger trg_%1$s_created_by before insert on public.%1$I for each row execute function public.set_created_by()', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- -----------------------------------------------------------------------------

alter table public.app_settings       enable row level security;
alter table public.profiles           enable row level security;
alter table public.staff              enable row level security;
alter table public.loyalty_programmes enable row level security;
alter table public.loyalty_cards      enable row level security;
alter table public.campaigns          enable row level security;
alter table public.purchases          enable row level security;
alter table public.stamp_transactions enable row level security;
alter table public.rewards            enable row level security;
alter table public.customer_rewards   enable row level security;
alter table public.redemptions        enable row level security;
alter table public.surveys            enable row level security;
alter table public.survey_questions   enable row level security;
alter table public.survey_responses   enable row level security;
alter table public.audit_logs         enable row level security;

-- Table privileges: start from nothing, then grant exactly what is needed.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.app_settings to anon, authenticated;
grant update (store_name, currency, timezone, contact_email, contact_phone, address, opening_hours) on public.app_settings to authenticated;

grant select on public.profiles, public.staff, public.loyalty_programmes, public.loyalty_cards,
                public.campaigns, public.purchases, public.stamp_transactions, public.rewards,
                public.customer_rewards, public.redemptions, public.surveys, public.survey_questions,
                public.survey_responses, public.audit_logs to authenticated;

-- Customers may edit ONLY these profile columns (never role, membership ID, email or status).
grant update (full_name, phone, date_of_birth, marketing_opt_in) on public.profiles to authenticated;

-- Configuration tables: writable via the API, but RLS limits it to permitted staff.
grant insert, update, delete on public.loyalty_programmes, public.rewards, public.campaigns,
                                public.surveys, public.survey_questions to authenticated;

-- ---- app_settings
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
drop policy if exists app_settings_admin_update on public.app_settings;
create policy app_settings_admin_update on public.app_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff_member()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---- staff
drop policy if exists staff_select on public.staff;
create policy staff_select on public.staff for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

-- ---- loyalty_programmes
drop policy if exists programmes_select on public.loyalty_programmes;
create policy programmes_select on public.loyalty_programmes for select to authenticated
  using (is_active or (select public.is_staff_member())
         or exists (select 1 from public.loyalty_cards c where c.programme_id = loyalty_programmes.id and c.customer_id = (select auth.uid())));
drop policy if exists programmes_insert on public.loyalty_programmes;
create policy programmes_insert on public.loyalty_programmes for insert to authenticated
  with check ((select public.has_permission('manage_programmes')));
drop policy if exists programmes_update on public.loyalty_programmes;
create policy programmes_update on public.loyalty_programmes for update to authenticated
  using ((select public.has_permission('manage_programmes'))) with check ((select public.has_permission('manage_programmes')));
drop policy if exists programmes_delete on public.loyalty_programmes;
create policy programmes_delete on public.loyalty_programmes for delete to authenticated
  using ((select public.has_permission('manage_programmes')));

-- ---- rewards
drop policy if exists rewards_select on public.rewards;
create policy rewards_select on public.rewards for select to authenticated
  using (is_active or (select public.is_staff_member())
         or exists (select 1 from public.customer_rewards cr where cr.reward_id = rewards.id and cr.customer_id = (select auth.uid())));
drop policy if exists rewards_insert on public.rewards;
create policy rewards_insert on public.rewards for insert to authenticated
  with check ((select public.has_permission('manage_rewards')));
drop policy if exists rewards_update on public.rewards;
create policy rewards_update on public.rewards for update to authenticated
  using ((select public.has_permission('manage_rewards'))) with check ((select public.has_permission('manage_rewards')));
drop policy if exists rewards_delete on public.rewards;
create policy rewards_delete on public.rewards for delete to authenticated
  using ((select public.has_permission('manage_rewards')));

-- ---- campaigns
drop policy if exists campaigns_select on public.campaigns;
create policy campaigns_select on public.campaigns for select to authenticated
  using ((is_active and now() between starts_at and ends_at) or (select public.is_staff_member()));
drop policy if exists campaigns_insert on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated
  with check ((select public.has_permission('manage_campaigns')));
drop policy if exists campaigns_update on public.campaigns;
create policy campaigns_update on public.campaigns for update to authenticated
  using ((select public.has_permission('manage_campaigns'))) with check ((select public.has_permission('manage_campaigns')));
drop policy if exists campaigns_delete on public.campaigns;
create policy campaigns_delete on public.campaigns for delete to authenticated
  using ((select public.has_permission('manage_campaigns')));

-- ---- surveys & questions
drop policy if exists surveys_select on public.surveys;
create policy surveys_select on public.surveys for select to authenticated
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
         or (select public.is_staff_member()));
drop policy if exists surveys_insert on public.surveys;
create policy surveys_insert on public.surveys for insert to authenticated
  with check ((select public.has_permission('manage_surveys')));
drop policy if exists surveys_update on public.surveys;
create policy surveys_update on public.surveys for update to authenticated
  using ((select public.has_permission('manage_surveys'))) with check ((select public.has_permission('manage_surveys')));
drop policy if exists surveys_delete on public.surveys;
create policy surveys_delete on public.surveys for delete to authenticated
  using ((select public.has_permission('manage_surveys')));

drop policy if exists survey_questions_select on public.survey_questions;
create policy survey_questions_select on public.survey_questions for select to authenticated
  using (exists (select 1 from public.surveys s where s.id = survey_questions.survey_id)); -- inherits survey visibility via RLS
drop policy if exists survey_questions_insert on public.survey_questions;
create policy survey_questions_insert on public.survey_questions for insert to authenticated
  with check ((select public.has_permission('manage_surveys')));
drop policy if exists survey_questions_update on public.survey_questions;
create policy survey_questions_update on public.survey_questions for update to authenticated
  using ((select public.has_permission('manage_surveys'))) with check ((select public.has_permission('manage_surveys')));
drop policy if exists survey_questions_delete on public.survey_questions;
create policy survey_questions_delete on public.survey_questions for delete to authenticated
  using ((select public.has_permission('manage_surveys')));

drop policy if exists survey_responses_select on public.survey_responses;
create policy survey_responses_select on public.survey_responses for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.has_permission('manage_surveys')));

-- ---- read-only (for the API) transactional tables
drop policy if exists cards_select on public.loyalty_cards;
create policy cards_select on public.loyalty_cards for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff_member()));
drop policy if exists purchases_select on public.purchases;
create policy purchases_select on public.purchases for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff_member()));
drop policy if exists stamp_tx_select on public.stamp_transactions;
create policy stamp_tx_select on public.stamp_transactions for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff_member()));
drop policy if exists customer_rewards_select on public.customer_rewards;
create policy customer_rewards_select on public.customer_rewards for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff_member()));
drop policy if exists redemptions_select on public.redemptions;
create policy redemptions_select on public.redemptions for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff_member()));

-- ---- audit logs: admins only
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- 5. ADMIN VIEWS (security_invoker → the caller's RLS still applies)
-- -----------------------------------------------------------------------------

create or replace view public.admin_customers with (security_invoker = true) as
select p.id, p.membership_id, p.full_name, p.email, p.phone, p.date_of_birth, p.is_active,
       p.marketing_opt_in, p.created_at,
       coalesce(c.stamps_collected, 0) as current_stamps,
       c.stamps_required,
       coalesce((select sum(t.stamps_awarded) from public.stamp_transactions t
                 where t.customer_id = p.id and t.status = 'completed'), 0)::int as total_stamps,
       (select count(*) from public.loyalty_cards lc where lc.customer_id = p.id and lc.status = 'completed')::int as completed_cards,
       (select count(*) from public.purchases pu where pu.customer_id = p.id)::int as purchase_count,
       (select max(t.created_at) from public.stamp_transactions t where t.customer_id = p.id) as last_stamp_at,
       (select count(*) from public.customer_rewards cr where cr.customer_id = p.id
          and cr.status in ('unlocked', 'redemption_requested'))::int as open_rewards
from public.profiles p
left join lateral (
  select lc.stamps_collected, lc.stamps_required
  from public.loyalty_cards lc join public.loyalty_programmes lp on lp.id = lc.programme_id and lp.is_active
  where lc.customer_id = p.id and lc.status = 'active'
  order by lc.created_at desc limit 1
) c on true
where p.role = 'customer';

create or replace view public.admin_stamp_transactions with (security_invoker = true) as
select t.*, c.full_name as customer_name, c.membership_id, s.full_name as staff_name, cp.title as campaign_title
from public.stamp_transactions t
join public.profiles c on c.id = t.customer_id
left join public.profiles s on s.id = t.staff_id
left join public.campaigns cp on cp.id = t.campaign_id;

create or replace view public.admin_purchases with (security_invoker = true) as
select pu.*, c.full_name as customer_name, c.membership_id, s.full_name as staff_name,
       t.stamps_awarded, t.status as stamp_status
from public.purchases pu
join public.profiles c on c.id = pu.customer_id
left join public.profiles s on s.id = pu.recorded_by
left join public.stamp_transactions t on t.purchase_id = pu.id;

create or replace view public.admin_customer_rewards with (security_invoker = true) as
select cr.*, r.title as reward_title, r.reward_type, r.value as reward_value,
       c.full_name as customer_name, c.membership_id, c.phone as customer_phone,
       s.full_name as redeemed_by_name,
       case when cr.status in ('unlocked', 'redemption_requested') and cr.expires_at is not null and cr.expires_at <= now()
            then 'expired' else cr.status end as effective_status
from public.customer_rewards cr
join public.rewards r on r.id = cr.reward_id
join public.profiles c on c.id = cr.customer_id
left join public.profiles s on s.id = cr.redeemed_by;

create or replace view public.admin_staff with (security_invoker = true) as
select p.id, p.full_name, p.email, p.phone, p.role, p.is_active as account_active, p.created_at,
       s.job_title, coalesce(s.permissions, '{}'::text[]) as permissions,
       case when p.role = 'admin' then true else coalesce(s.is_active, false) end as staff_active,
       (select count(*) from public.stamp_transactions t where t.staff_id = p.id)::int as stamp_tx_count,
       (select coalesce(sum(t.stamps_awarded), 0) from public.stamp_transactions t where t.staff_id = p.id and t.status = 'completed')::int as stamps_awarded,
       (select count(*) from public.redemptions r where r.staff_id = p.id)::int as redemptions_count,
       (select max(a.created_at) from public.audit_logs a where a.actor_id = p.id) as last_activity_at
from public.profiles p left join public.staff s on s.profile_id = p.id
where p.role in ('staff', 'admin');

-- Supabase's default privileges grant ALL on new views to anon/authenticated.
-- Reset them to read-only for signed-in users.
revoke all on public.admin_customers, public.admin_stamp_transactions, public.admin_purchases,
              public.admin_customer_rewards, public.admin_staff from anon, authenticated;
grant select on public.admin_customers, public.admin_stamp_transactions, public.admin_purchases,
                public.admin_customer_rewards, public.admin_staff to authenticated;

-- -----------------------------------------------------------------------------
-- 6. SERVER-SIDE OPERATIONS (RPC functions)
-- -----------------------------------------------------------------------------

-- Is a mobile number free? Used by the registration form (the UNIQUE
-- constraint is the real guarantee; this just gives a friendlier message).
create or replace function public.is_phone_available(p_phone text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where phone = public.normalize_phone(p_phone));
$$;

-- Mark vouchers past their expiry date as expired.
create or replace function public.expire_rewards()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update customer_rewards set status = 'expired'
  where status in ('unlocked', 'redemption_requested') and expires_at is not null and expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.new_voucher_code()
returns text language plpgsql volatile security definer set search_path = public as $$
declare v text;
begin
  loop
    v := 'BFH-' || public.random_code(4) || '-' || public.random_code(4);
    exit when not exists (select 1 from customer_rewards where voucher_code = v);
  end loop;
  return v;
end $$;

-- Internal: issue a reward voucher (respects validity window and total limit).
-- Returns the new customer_rewards row as jsonb, or NULL if not issued.
create or replace function public._issue_reward(p_customer uuid, p_reward uuid, p_card uuid, p_issue_key text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r      rewards%rowtype;
  v_used int;
  v_row  customer_rewards%rowtype;
begin
  -- Lock the reward so concurrent issues can't exceed redemption_limit.
  select * into r from rewards where id = p_reward for update;
  if not found or not r.is_active then return null; end if;
  if r.valid_from is not null and r.valid_from > now() then return null; end if;
  if r.valid_until is not null and r.valid_until <= now() then return null; end if;
  if r.redemption_limit is not null then
    select count(*) into v_used from customer_rewards where reward_id = r.id and status <> 'cancelled';
    if v_used >= r.redemption_limit then return null; end if;
  end if;

  insert into customer_rewards (customer_id, reward_id, card_id, issue_key, voucher_code, expires_at, issued_by, note)
  values (p_customer, r.id, p_card, p_issue_key, public.new_voucher_code(),
          now() + make_interval(days => r.validity_days), auth.uid(), p_note)
  on conflict (customer_id, reward_id, issue_key) do nothing
  returning * into v_row;

  if v_row.id is null then return null; end if;
  return jsonb_build_object('id', v_row.id, 'title', r.title, 'voucher_code', v_row.voucher_code, 'expires_at', v_row.expires_at);
end $$;

-- Find customers by QR payload, membership ID, phone, email, or name.
create or replace function public.lookup_customer(p_query text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  q       text := btrim(coalesce(p_query, ''));
  v_digits text;
  v_ids   uuid[];
  v_prog  loyalty_programmes%rowtype;
  v_like  text;
begin
  if not (public.has_permission('award_stamps') or public.has_permission('process_redemptions')
          or public.has_permission('view_customers')) then
    perform public._fail('NOT_AUTHORISED', 'You do not have permission to look up customers.');
  end if;
  if char_length(q) < 2 or char_length(q) > 120 then
    perform public._fail('INVALID_QUERY', 'Enter at least 2 characters.');
  end if;

  -- Strip the QR prefix if a scanned payload was passed in.
  if upper(q) like 'BONFREEHUB:MEMBER:%' then q := substr(q, char_length('BONFREEHUB:MEMBER:') + 1); end if;
  v_digits := regexp_replace(q, '[^0-9]', '', 'g');

  perform public.expire_rewards();

  select array_agg(id) into v_ids from (
    select id from profiles
    where role = 'customer' and (
          membership_id = upper(q)
       or lower(email) = lower(q)
       or (char_length(v_digits) >= 7 and regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') = v_digits))
    limit 10) s;

  -- Fall back to a partial name / membership search (manual lookup).
  if v_ids is null then
    v_like := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    select array_agg(id) into v_ids from (
      select id from profiles
      where role = 'customer' and (full_name ilike v_like or membership_id ilike v_like)
      order by full_name limit 10) s;
  end if;

  select * into v_prog from loyalty_programmes where is_active limit 1;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'membership_id', p.membership_id, 'full_name', p.full_name, 'email', p.email,
      'phone', p.phone, 'is_active', p.is_active, 'created_at', p.created_at,
      'card', (select jsonb_build_object('id', c.id, 'stamps_collected', c.stamps_collected, 'stamps_required', c.stamps_required)
               from loyalty_cards c where c.customer_id = p.id and c.programme_id = v_prog.id and c.status = 'active' limit 1),
      'programme', case when v_prog.id is null then null else jsonb_build_object(
                     'id', v_prog.id, 'name', v_prog.name, 'stamps_required', v_prog.stamps_required,
                     'min_purchase_amount', v_prog.min_purchase_amount, 'cooldown_minutes', v_prog.cooldown_minutes) end,
      'total_stamps', (select coalesce(sum(t.stamps_awarded), 0) from stamp_transactions t where t.customer_id = p.id and t.status = 'completed'),
      'last_stamp_at', (select max(t.created_at) from stamp_transactions t where t.customer_id = p.id and t.status = 'completed'),
      'cooldown_until', (select max(t.created_at) + make_interval(mins => coalesce(v_prog.cooldown_minutes, 0))
                         from stamp_transactions t where t.customer_id = p.id and t.status = 'completed'),
      'open_rewards', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', cr.id, 'title', r.title, 'voucher_code', cr.voucher_code, 'status', cr.status,
                          'expires_at', cr.expires_at) order by cr.unlocked_at)
                        from customer_rewards cr join rewards r on r.id = cr.reward_id
                        where cr.customer_id = p.id and cr.status in ('unlocked', 'redemption_requested')), '[]'::jsonb)
    ) order by p.full_name)
    from profiles p where p.id = any (v_ids)), '[]'::jsonb);
end $$;

-- ★ THE core operation: award stamps for a verified purchase.
create or replace function public.award_stamps(
  p_customer_id        uuid,
  p_purchase_reference text,
  p_amount             numeric,
  p_note               text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_staff        uuid := auth.uid();
  v_cust         profiles%rowtype;
  v_prog         loyalty_programmes%rowtype;
  v_campaign     campaigns%rowtype;
  v_card         loyalty_cards%rowtype;
  v_ref          text := upper(btrim(coalesce(p_purchase_reference, '')));
  v_amount       numeric(12,2);
  v_last         timestamptz;
  v_purchase_id  uuid;
  v_base         int;
  v_total        int;
  v_remaining    int;
  v_old          int;
  v_add          int;
  v_first_card   uuid;
  v_completed    int := 0;
  v_unlocked     jsonb := '[]'::jsonb;
  v_issued       jsonb;
  v_txn          uuid;
  r              record;
begin
  -- 1. Permission & input validation
  if not public.has_permission('award_stamps') then
    perform public._fail('NOT_AUTHORISED', 'You do not have permission to award stamps.');
  end if;
  if v_ref !~ '^[A-Z0-9][A-Z0-9/_.-]{0,63}$' then
    perform public._fail('INVALID_REFERENCE', 'Enter a valid receipt / invoice number (letters, numbers, - / _ . only, max 64).');
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    perform public._fail('INVALID_AMOUNT', 'Enter a valid purchase amount.');
  end if;
  v_amount := round(p_amount, 2);
  if v_amount <= 0 then
    perform public._fail('INVALID_AMOUNT', 'Enter a valid purchase amount.');
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    perform public._fail('INVALID_NOTE', 'Note must be 300 characters or fewer.');
  end if;

  -- 2. Lock the customer row: concurrent scans for the same customer queue up here,
  --    so cooldown and duplicate checks below cannot race.
  select * into v_cust from profiles where id = p_customer_id for update;
  if not found then perform public._fail('CUSTOMER_NOT_FOUND', 'Customer not found.'); end if;
  if v_cust.role <> 'customer' then perform public._fail('NOT_A_CUSTOMER', 'Staff and admin accounts cannot collect stamps.'); end if;
  if not v_cust.is_active then perform public._fail('CUSTOMER_INACTIVE', 'This membership is deactivated.'); end if;
  if v_cust.id = v_staff then perform public._fail('SELF_AWARD', 'You cannot award stamps to yourself.'); end if;

  -- 3. Duplicate receipt (the unique index is the final guarantee)
  if exists (select 1 from purchases where purchase_reference = v_ref) then
    perform public._fail('DUPLICATE_PURCHASE', format('Receipt %s has already been recorded. Stamps cannot be awarded twice for one purchase.', v_ref));
  end if;

  -- 4. Programme rules
  select * into v_prog from loyalty_programmes
  where is_active and (valid_from is null or valid_from <= now()) and (valid_until is null or valid_until > now())
  limit 1;
  if not found then perform public._fail('NO_ACTIVE_PROGRAMME', 'There is no active loyalty programme right now.'); end if;

  if v_cust.created_at > now() - make_interval(days => v_prog.min_membership_days) then
    perform public._fail('NOT_ELIGIBLE', format('Members become eligible %s day(s) after joining.', v_prog.min_membership_days));
  end if;

  if v_prog.cooldown_minutes > 0 then
    select max(created_at) into v_last from stamp_transactions where customer_id = v_cust.id and status = 'completed';
    if v_last is not null and v_last > now() - make_interval(mins => v_prog.cooldown_minutes) then
      perform public._fail('COOLDOWN', format('Stamps were already awarded to this customer at %s. Next award allowed after a %s-minute cooldown.',
        to_char(v_last, 'HH24:MI'), v_prog.cooldown_minutes));
    end if;
  end if;

  -- 5. Record the purchase (always — even if it doesn't qualify)
  insert into purchases (customer_id, programme_id, purchase_reference, amount, qualified, recorded_by)
  values (v_cust.id, v_prog.id, v_ref, v_amount, v_amount >= v_prog.min_purchase_amount, v_staff)
  returning id into v_purchase_id;

  if v_amount < v_prog.min_purchase_amount then
    perform public.write_audit('purchase.not_qualified', 'purchases', v_purchase_id::text,
      jsonb_build_object('customer_id', v_cust.id, 'reference', v_ref, 'amount', v_amount));
    return jsonb_build_object('status', 'not_qualified', 'purchase_id', v_purchase_id, 'stamps_awarded', 0,
                              'min_purchase_amount', v_prog.min_purchase_amount);
  end if;

  -- 6. How many stamps? (server decides — never trust a client-supplied count)
  if v_prog.amount_per_stamp is not null then
    v_base := floor(v_amount / v_prog.amount_per_stamp)::int;
  else
    v_base := v_prog.stamps_per_purchase;
  end if;
  v_base := greatest(1, least(v_base, v_prog.max_stamps_per_transaction));

  select * into v_campaign from campaigns
  where is_active and campaign_type = 'loyalty_offer' and now() >= starts_at and now() < ends_at
  order by stamp_multiplier desc, bonus_stamps desc limit 1;
  if found then
    v_total := floor(v_base * v_campaign.stamp_multiplier)::int + v_campaign.bonus_stamps;
  else
    v_total := v_base;
  end if;
  v_total := least(greatest(v_total, 1), 30);

  -- 7. Fill cards. Overflow carries into a fresh card.
  v_remaining := v_total;
  while v_remaining > 0 loop
    select * into v_card from loyalty_cards
    where customer_id = v_cust.id and programme_id = v_prog.id and status = 'active' for update;
    if not found then
      insert into loyalty_cards (customer_id, programme_id, stamps_required)
      values (v_cust.id, v_prog.id, v_prog.stamps_required) returning * into v_card;
    end if;
    v_first_card := coalesce(v_first_card, v_card.id);

    v_old := v_card.stamps_collected;
    v_add := least(v_remaining, v_card.stamps_required - v_old);
    if v_add <= 0 then perform public._fail('CARD_STATE', 'Loyalty card is in an invalid state. Please contact an admin.'); end if;

    update loyalty_cards
       set stamps_collected = v_old + v_add,
           status       = case when v_old + v_add >= stamps_required then 'completed' else 'active' end,
           completed_at = case when v_old + v_add >= stamps_required then now() else null end
     where id = v_card.id;

    -- Unlock every reward tier crossed by this award.
    for r in select id from rewards
             where programme_id = v_prog.id and is_active
               and required_stamps > v_old and required_stamps <= v_old + v_add
             order by required_stamps loop
      v_issued := public._issue_reward(v_cust.id, r.id, v_card.id, 'card:' || v_card.id::text);
      if v_issued is not null then v_unlocked := v_unlocked || jsonb_build_array(v_issued); end if;
    end loop;

    if v_old + v_add >= v_card.stamps_required then v_completed := v_completed + 1; end if;
    v_remaining := v_remaining - v_add;
  end loop;

  -- 8. Transaction record + audit
  insert into stamp_transactions (customer_id, card_id, purchase_id, staff_id, campaign_id,
                                  purchase_reference, purchase_amount, stamps_awarded, note)
  values (v_cust.id, v_first_card, v_purchase_id, v_staff, v_campaign.id,
          v_ref, v_amount, v_total, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_txn;

  perform public.write_audit('stamps.awarded', 'stamp_transactions', v_txn::text,
    jsonb_build_object('customer_id', v_cust.id, 'reference', v_ref, 'amount', v_amount,
                       'stamps', v_total, 'cards_completed', v_completed, 'rewards_unlocked', jsonb_array_length(v_unlocked)));

  -- Re-read the last card touched (both cards share created_at inside one transaction).
  select * into v_card from loyalty_cards where id = v_card.id;

  return jsonb_build_object(
    'status', 'awarded',
    'transaction_id', v_txn,
    'purchase_id', v_purchase_id,
    'stamps_awarded', v_total,
    'campaign', case when v_campaign.id is null then null else v_campaign.title end,
    'cards_completed', v_completed,
    'rewards_unlocked', v_unlocked,
    'card', jsonb_build_object('id', v_card.id, 'stamps_collected', v_card.stamps_collected,
                               'stamps_required', v_card.stamps_required, 'status', v_card.status));
end $$;

-- Admin: reverse a mistaken stamp transaction (only while its card is still active).
create or replace function public.reverse_stamp_transaction(p_transaction_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t  stamp_transactions%rowtype;
  c  loyalty_cards%rowtype;
  v_new int;
begin
  if not public.is_admin() then perform public._fail('NOT_AUTHORISED', 'Only admins can reverse stamp transactions.'); end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then perform public._fail('REASON_REQUIRED', 'Please give a reason for the reversal.'); end if;

  select * into t from stamp_transactions where id = p_transaction_id for update;
  if not found then perform public._fail('NOT_FOUND', 'Transaction not found.'); end if;
  if t.status <> 'completed' then perform public._fail('ALREADY_REVERSED', 'This transaction has already been reversed.'); end if;

  select * into c from loyalty_cards where id = t.card_id for update;
  if not found or c.status <> 'active' or c.stamps_collected < t.stamps_awarded then
    perform public._fail('CANNOT_REVERSE', 'This transaction completed a card or spans cards, so it cannot be reversed automatically. Cancel the related voucher instead.');
  end if;
  v_new := c.stamps_collected - t.stamps_awarded;

  if exists (select 1 from customer_rewards cr join rewards r on r.id = cr.reward_id
             where cr.card_id = c.id and r.required_stamps > v_new and cr.status = 'redeemed') then
    perform public._fail('REWARD_ALREADY_USED', 'A reward unlocked by these stamps has already been redeemed.');
  end if;

  update loyalty_cards set stamps_collected = v_new where id = c.id;
  update customer_rewards cr set status = 'cancelled', note = 'Cancelled: stamp reversal'
   from rewards r
   where r.id = cr.reward_id and cr.card_id = c.id and r.required_stamps > v_new
     and cr.status in ('unlocked', 'redemption_requested', 'expired');
  update stamp_transactions set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(),
         reversal_reason = btrim(p_reason) where id = t.id;
  update purchases set qualified = false where id = t.purchase_id;

  perform public.write_audit('stamps.reversed', 'stamp_transactions', t.id::text,
    jsonb_build_object('customer_id', t.customer_id, 'stamps', t.stamps_awarded, 'reason', btrim(p_reason)));
  return jsonb_build_object('status', 'reversed', 'card_stamps', v_new);
end $$;

-- Customer: ask to redeem one of their own unlocked vouchers.
create or replace function public.request_redemption(p_customer_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v customer_rewards%rowtype;
begin
  if auth.uid() is null then perform public._fail('NOT_AUTHENTICATED', 'Please sign in.'); end if;
  perform public.expire_rewards();
  update customer_rewards set status = 'redemption_requested', requested_at = now()
   where id = p_customer_reward_id and customer_id = auth.uid() and status = 'unlocked'
     and (expires_at is null or expires_at > now())
  returning * into v;
  if v.id is null then
    perform public._fail('NOT_REDEEMABLE', 'This reward cannot be redeemed — it may already be used, expired, or not belong to you.');
  end if;
  perform public.write_audit('redemption.requested', 'customer_rewards', v.id::text, jsonb_build_object('voucher', v.voucher_code));
  return jsonb_build_object('status', v.status, 'voucher_code', v.voucher_code);
end $$;

-- Customer: cancel their own pending request.
create or replace function public.cancel_redemption_request(p_customer_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v customer_rewards%rowtype;
begin
  update customer_rewards set status = 'unlocked', requested_at = null
   where id = p_customer_reward_id and customer_id = auth.uid() and status = 'redemption_requested'
  returning * into v;
  if v.id is null then perform public._fail('NOT_PENDING', 'There is no pending request for this reward.'); end if;
  perform public.write_audit('redemption.request_cancelled', 'customer_rewards', v.id::text, '{}'::jsonb);
  return jsonb_build_object('status', v.status);
end $$;

-- Staff: find a voucher by code.
create or replace function public.lookup_voucher(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('process_redemptions') then
    perform public._fail('NOT_AUTHORISED', 'You do not have permission to process redemptions.');
  end if;
  perform public.expire_rewards();
  return (
    select to_jsonb(v) from public.admin_customer_rewards v
    where v.voucher_code = upper(btrim(coalesce(p_code, ''))) limit 1);
end $$;

-- Staff: complete a redemption in store. Single use is guaranteed by the row
-- lock + status check + UNIQUE(redemptions.customer_reward_id).
create or replace function public.complete_redemption(p_customer_reward_id uuid, p_purchase_reference text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v     customer_rewards%rowtype;
  v_c   profiles%rowtype;
  v_ref text := nullif(upper(btrim(coalesce(p_purchase_reference, ''))), '');
begin
  if not public.has_permission('process_redemptions') then
    perform public._fail('NOT_AUTHORISED', 'You do not have permission to process redemptions.');
  end if;
  if v_ref is not null and v_ref !~ '^[A-Z0-9][A-Z0-9/_.-]{0,63}$' then
    perform public._fail('INVALID_REFERENCE', 'Enter a valid receipt number or leave it empty.');
  end if;
  if p_note is not null and char_length(p_note) > 300 then perform public._fail('INVALID_NOTE', 'Note too long.'); end if;

  select * into v from customer_rewards where id = p_customer_reward_id for update;
  if not found then perform public._fail('NOT_FOUND', 'Voucher not found.'); end if;
  if v.status = 'redeemed' then perform public._fail('ALREADY_REDEEMED', format('Voucher %s was already redeemed on %s.', v.voucher_code, to_char(v.redeemed_at, 'DD Mon YYYY HH24:MI'))); end if;
  if v.status not in ('unlocked', 'redemption_requested') then perform public._fail('NOT_REDEEMABLE', format('Voucher is %s and cannot be redeemed.', v.status)); end if;
  if v.expires_at is not null and v.expires_at <= now() then
    update customer_rewards set status = 'expired' where id = v.id;
    perform public._fail('EXPIRED', 'This voucher has expired.');
  end if;
  if v.customer_id = auth.uid() then perform public._fail('SELF_REDEEM', 'You cannot redeem your own voucher.'); end if;

  select * into v_c from profiles where id = v.customer_id;
  if not v_c.is_active then perform public._fail('CUSTOMER_INACTIVE', 'This membership is deactivated.'); end if;

  insert into redemptions (customer_reward_id, customer_id, reward_id, staff_id, purchase_reference, note)
  values (v.id, v.customer_id, v.reward_id, auth.uid(), v_ref, nullif(btrim(coalesce(p_note, '')), ''));
  update customer_rewards set status = 'redeemed', redeemed_at = now(), redeemed_by = auth.uid() where id = v.id;

  perform public.write_audit('redemption.completed', 'customer_rewards', v.id::text,
    jsonb_build_object('voucher', v.voucher_code, 'customer_id', v.customer_id, 'reference', v_ref));
  return jsonb_build_object('status', 'redeemed', 'voucher_code', v.voucher_code, 'customer_name', v_c.full_name);
end $$;

-- Staff: decline a pending request (voucher goes back to "unlocked").
create or replace function public.reject_redemption_request(p_customer_reward_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v customer_rewards%rowtype;
begin
  if not public.has_permission('process_redemptions') then
    perform public._fail('NOT_AUTHORISED', 'You do not have permission to process redemptions.');
  end if;
  update customer_rewards set status = 'unlocked', requested_at = null
   where id = p_customer_reward_id and status = 'redemption_requested' returning * into v;
  if v.id is null then perform public._fail('NOT_PENDING', 'This request is no longer pending.'); end if;
  perform public.write_audit('redemption.request_rejected', 'customer_rewards', v.id::text, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('status', v.status);
end $$;

-- Manager: cancel an issued voucher.
create or replace function public.cancel_customer_reward(p_customer_reward_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v customer_rewards%rowtype;
begin
  if not public.has_permission('manage_rewards') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to manage rewards.'); end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then perform public._fail('REASON_REQUIRED', 'Please give a reason.'); end if;
  update customer_rewards set status = 'cancelled', note = left('Cancelled: ' || btrim(p_reason), 300)
   where id = p_customer_reward_id and status in ('unlocked', 'redemption_requested', 'expired') returning * into v;
  if v.id is null then perform public._fail('NOT_CANCELLABLE', 'Only unused vouchers can be cancelled.'); end if;
  perform public.write_audit('reward.cancelled', 'customer_rewards', v.id::text, jsonb_build_object('reason', btrim(p_reason)));
  return jsonb_build_object('status', v.status);
end $$;

-- Manager: give a reward to a specific customer (special offers, goodwill).
create or replace function public.grant_reward(p_customer_id uuid, p_reward_id uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_c   profiles%rowtype;
  v_res jsonb;
begin
  if not public.has_permission('manage_rewards') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to issue rewards.'); end if;
  select * into v_c from profiles where id = p_customer_id;
  if not found or v_c.role <> 'customer' then perform public._fail('CUSTOMER_NOT_FOUND', 'Customer not found.'); end if;
  if not v_c.is_active then perform public._fail('CUSTOMER_INACTIVE', 'This membership is deactivated.'); end if;
  v_res := public._issue_reward(p_customer_id, p_reward_id, null, 'manual:' || gen_random_uuid()::text, left(p_note, 300));
  if v_res is null then perform public._fail('NOT_ISSUED', 'Reward could not be issued (inactive, outside its validity window, or its limit has been reached).'); end if;
  perform public.write_audit('reward.granted', 'customer_rewards', v_res ->> 'id', jsonb_build_object('customer_id', p_customer_id, 'reward_id', p_reward_id));
  return v_res;
end $$;

-- Manager: issue a birthday reward to every customer whose birthday is this month.
-- Safe to click repeatedly: each customer gets it at most once per year.
create or replace function public.issue_birthday_rewards(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r     rewards%rowtype;
  v_tz  text;
  v_now timestamp;
  v_count int := 0;
  c     record;
begin
  if not public.has_permission('manage_rewards') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to issue rewards.'); end if;
  select * into r from rewards where id = p_reward_id;
  if not found or r.reward_type <> 'birthday' then perform public._fail('INVALID_REWARD', 'Choose an active birthday reward.'); end if;
  select timezone into v_tz from app_settings where id = 1;
  v_now := now() at time zone coalesce(v_tz, 'UTC');

  for c in select id from profiles
           where role = 'customer' and is_active and date_of_birth is not null
             and extract(month from date_of_birth) = extract(month from v_now) loop
    if public._issue_reward(c.id, r.id, null, 'birthday:' || extract(year from v_now)::int::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  perform public.write_audit('reward.birthday_batch', 'rewards', r.id::text, jsonb_build_object('issued', v_count));
  return jsonb_build_object('issued', v_count);
end $$;

-- Manager: make a programme the (single) active one, or deactivate it.
create or replace function public.set_programme_active(p_programme_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('manage_programmes') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to manage programmes.'); end if;
  if not exists (select 1 from loyalty_programmes where id = p_programme_id) then perform public._fail('NOT_FOUND', 'Programme not found.'); end if;
  if p_active then
    update loyalty_programmes set is_active = false where is_active and id <> p_programme_id;
  end if;
  update loyalty_programmes set is_active = p_active where id = p_programme_id;
  return jsonb_build_object('id', p_programme_id, 'is_active', p_active);
end $$;

-- Manager: edit a customer's details / activate / deactivate.
create or replace function public.admin_update_customer(p_customer_id uuid, p_full_name text, p_phone text,
                                                        p_date_of_birth date, p_is_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v profiles%rowtype;
begin
  if not public.has_permission('manage_customers') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to edit customers.'); end if;
  if p_full_name is null or char_length(btrim(p_full_name)) < 2 then perform public._fail('INVALID_NAME', 'Enter a valid name.'); end if;
  if public.normalize_phone(p_phone) is not null and exists (select 1 from profiles where phone = public.normalize_phone(p_phone) and id <> p_customer_id) then
    perform public._fail('DUPLICATE_PHONE', 'Another member already uses this mobile number.');
  end if;
  update profiles set full_name = p_full_name, phone = p_phone, date_of_birth = p_date_of_birth, is_active = coalesce(p_is_active, is_active)
   where id = p_customer_id and role = 'customer' returning * into v;
  if v.id is null then perform public._fail('NOT_FOUND', 'Customer not found.'); end if;
  perform public.write_audit('customer.updated', 'profiles', v.id::text,
    jsonb_build_object('full_name', v.full_name, 'phone', v.phone, 'is_active', v.is_active));
  return to_jsonb(v);
end $$;

-- Admin: make an existing account a staff member or admin.
create or replace function public.admin_set_staff(p_email text, p_role text, p_permissions text[], p_job_title text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v profiles%rowtype;
begin
  if not public.is_admin() then perform public._fail('NOT_AUTHORISED', 'Only admins can manage staff.'); end if;
  if p_role not in ('staff', 'admin') then perform public._fail('INVALID_ROLE', 'Role must be staff or admin.'); end if;
  select * into v from profiles where lower(email) = lower(btrim(coalesce(p_email, ''))) for update;
  if not found then
    perform public._fail('ACCOUNT_NOT_FOUND', 'No account uses that email. Ask the person to register first (or add them in Supabase → Authentication → Users), then try again.');
  end if;
  if v.id = auth.uid() then perform public._fail('SELF_CHANGE', 'You cannot change your own role.'); end if;

  update profiles set role = p_role, is_active = true where id = v.id;
  insert into staff (profile_id, job_title, permissions, is_active, created_by)
  values (v.id, nullif(btrim(coalesce(p_job_title, '')), ''), coalesce(p_permissions, '{}'), true, auth.uid())
  on conflict (profile_id) do update set job_title = excluded.job_title, permissions = excluded.permissions, is_active = true;

  perform public.write_audit('staff.set', 'staff', v.id::text, jsonb_build_object('email', v.email, 'role', p_role, 'permissions', p_permissions));
  return jsonb_build_object('id', v.id, 'full_name', v.full_name, 'role', p_role);
end $$;

create or replace function public.admin_update_staff(p_profile_id uuid, p_role text, p_permissions text[], p_job_title text, p_is_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v profiles%rowtype;
begin
  if not public.is_admin() then perform public._fail('NOT_AUTHORISED', 'Only admins can manage staff.'); end if;
  if p_profile_id = auth.uid() then perform public._fail('SELF_CHANGE', 'You cannot change your own role or status.'); end if;
  if p_role not in ('staff', 'admin') then perform public._fail('INVALID_ROLE', 'Role must be staff or admin.'); end if;
  select * into v from profiles where id = p_profile_id and role in ('staff', 'admin') for update;
  if not found then perform public._fail('NOT_FOUND', 'Staff member not found.'); end if;

  update profiles set role = p_role where id = v.id;
  insert into staff (profile_id, job_title, permissions, is_active, created_by)
  values (v.id, nullif(btrim(coalesce(p_job_title, '')), ''), coalesce(p_permissions, '{}'), coalesce(p_is_active, true), auth.uid())
  on conflict (profile_id) do update set job_title = excluded.job_title, permissions = excluded.permissions, is_active = excluded.is_active;

  perform public.write_audit('staff.updated', 'staff', v.id::text,
    jsonb_build_object('role', p_role, 'permissions', p_permissions, 'is_active', p_is_active));
  return jsonb_build_object('id', v.id, 'role', p_role, 'is_active', p_is_active);
end $$;

-- Admin: remove staff access (account becomes a normal customer account).
create or replace function public.admin_remove_staff(p_profile_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public._fail('NOT_AUTHORISED', 'Only admins can manage staff.'); end if;
  if p_profile_id = auth.uid() then perform public._fail('SELF_CHANGE', 'You cannot remove your own access.'); end if;
  update profiles set role = 'customer' where id = p_profile_id and role in ('staff', 'admin');
  if not found then perform public._fail('NOT_FOUND', 'Staff member not found.'); end if;
  update staff set is_active = false, permissions = '{}' where profile_id = p_profile_id;
  perform public.write_audit('staff.removed', 'staff', p_profile_id::text, '{}'::jsonb);
  return jsonb_build_object('id', p_profile_id, 'role', 'customer');
end $$;

-- Customer: submit a survey (validated server-side).
create or replace function public.submit_survey_response(p_survey_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s     surveys%rowtype;
  q     survey_questions%rowtype;
  v_ans jsonb;
  v_clean jsonb := '{}'::jsonb;
  v_rating numeric;
begin
  if auth.uid() is null then perform public._fail('NOT_AUTHENTICATED', 'Please sign in.'); end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then perform public._fail('INVALID_ANSWERS', 'Invalid answers.'); end if;
  select * into s from surveys where id = p_survey_id;
  if not found or not s.is_active or (s.starts_at is not null and s.starts_at > now()) or (s.ends_at is not null and s.ends_at <= now()) then
    perform public._fail('SURVEY_CLOSED', 'This survey is not open.');
  end if;
  if exists (select 1 from survey_responses where survey_id = s.id and customer_id = auth.uid()) then
    perform public._fail('ALREADY_RESPONDED', 'You have already completed this survey. Thank you!');
  end if;

  for q in select * from survey_questions where survey_id = s.id order by position loop
    v_ans := p_answers -> q.id::text;
    if v_ans is null or v_ans = 'null'::jsonb or (jsonb_typeof(v_ans) = 'string' and btrim(v_ans #>> '{}') = '') then
      if q.is_required then perform public._fail('MISSING_ANSWER', format('Please answer: %s', q.question_text)); end if;
      continue;
    end if;
    if q.question_type = 'rating' then
      if jsonb_typeof(v_ans) <> 'number' then perform public._fail('INVALID_ANSWER', format('Rating required for: %s', q.question_text)); end if;
      v_rating := (v_ans #>> '{}')::numeric;
      if v_rating < 1 or v_rating > 5 or v_rating <> trunc(v_rating) then perform public._fail('INVALID_ANSWER', 'Ratings must be 1 to 5.'); end if;
    elsif q.question_type = 'multiple_choice' then
      if jsonb_typeof(v_ans) <> 'string' or not (q.options @> jsonb_build_array(v_ans)) then
        perform public._fail('INVALID_ANSWER', format('Choose one of the options for: %s', q.question_text));
      end if;
    else
      if jsonb_typeof(v_ans) <> 'string' or char_length(v_ans #>> '{}') > 1000 then
        perform public._fail('INVALID_ANSWER', 'Text answers must be 1000 characters or fewer.');
      end if;
    end if;
    v_clean := v_clean || jsonb_build_object(q.id::text, v_ans);
  end loop;

  insert into survey_responses (survey_id, customer_id, answers) values (s.id, auth.uid(), v_clean);
  return jsonb_build_object('status', 'submitted');
end $$;

-- Manager: aggregated survey results.
create or replace function public.survey_results(p_survey_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('manage_surveys') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to view survey results.'); end if;
  return jsonb_build_object(
    'responses', (select count(*) from survey_responses where survey_id = p_survey_id),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'question_text', q.question_text, 'question_type', q.question_type, 'options', q.options,
        'answered', (select count(*) from survey_responses r where r.survey_id = p_survey_id and r.answers ? q.id::text),
        'average', case when q.question_type = 'rating' then
           (select round(avg((r.answers ->> q.id::text)::numeric), 2) from survey_responses r
             where r.survey_id = p_survey_id and jsonb_typeof(r.answers -> q.id::text) = 'number') end,
        'counts', case when q.question_type in ('multiple_choice', 'rating') then
           (select coalesce(jsonb_object_agg(a.val, a.n), '{}'::jsonb) from (
              select r.answers ->> q.id::text as val, count(*) as n from survey_responses r
              where r.survey_id = p_survey_id and r.answers ? q.id::text group by 1) a) end
      ) order by q.position)
      from survey_questions q where q.survey_id = p_survey_id), '[]'::jsonb));
end $$;

-- Dashboard numbers for the admin overview.
create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_tz text;
begin
  if not public.has_permission('view_reports') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to view reports.'); end if;
  perform public.expire_rewards();
  select timezone into v_tz from app_settings where id = 1;
  v_tz := coalesce(v_tz, 'UTC');
  return jsonb_build_object(
    'total_customers',    (select count(*) from profiles where role = 'customer'),
    'active_customers',   (select count(distinct customer_id) from stamp_transactions where status = 'completed' and created_at > now() - interval '90 days'),
    'total_cards',        (select count(*) from loyalty_cards),
    'completed_cards',    (select count(*) from loyalty_cards where status = 'completed'),
    'stamps_issued',      (select coalesce(sum(stamps_awarded), 0) from stamp_transactions where status = 'completed'),
    'rewards_unlocked',   (select count(*) from customer_rewards where status <> 'cancelled'),
    'rewards_redeemed',   (select count(*) from customer_rewards where status = 'redeemed'),
    'pending_redemptions',(select count(*) from customer_rewards where status = 'redemption_requested'),
    'qualifying_purchases',(select count(*) from purchases where qualified),
    'purchase_value',     (select coalesce(sum(amount), 0) from purchases where qualified),
    'growth', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'registrations', d.n) order by d.day) from (
        select g.day::date as day,
               (select count(*) from profiles p where p.role = 'customer' and (p.created_at at time zone v_tz)::date = g.day::date) as n
        from generate_series((now() at time zone v_tz)::date - 29, (now() at time zone v_tz)::date, interval '1 day') g(day)) d), '[]'::jsonb),
    'recent_customers', coalesce((select jsonb_agg(x) from (
        select id, full_name, membership_id, created_at from profiles where role = 'customer' order by created_at desc limit 6) x), '[]'::jsonb),
    'recent_transactions', coalesce((select jsonb_agg(x) from (
        select id, customer_name, membership_id, staff_name, purchase_reference, purchase_amount, stamps_awarded, status, created_at
        from admin_stamp_transactions order by created_at desc limit 8) x), '[]'::jsonb),
    'recent_redemptions', coalesce((select jsonb_agg(x) from (
        select id, customer_name, reward_title, voucher_code, status, requested_at, redeemed_at, redeemed_by_name
        from admin_customer_rewards where status in ('redeemed', 'redemption_requested')
        order by coalesce(redeemed_at, requested_at) desc limit 6) x), '[]'::jsonb)
  );
end $$;

-- Reports & analytics. p_report is one of the names below.
create or replace function public.report(p_report text, p_from date default null, p_to date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tz   text;
  v_from date;
  v_to   date;
  v_res  jsonb;
begin
  if not public.has_permission('view_reports') then perform public._fail('NOT_AUTHORISED', 'You do not have permission to view reports.'); end if;
  select timezone into v_tz from app_settings where id = 1;
  v_tz := coalesce(v_tz, 'UTC');
  v_to := coalesce(p_to, (now() at time zone v_tz)::date);
  v_from := coalesce(p_from, v_to - 29);
  if v_from > v_to then perform public._fail('INVALID_RANGE', 'Start date must be before end date.'); end if;
  if v_to - v_from > 731 then perform public._fail('INVALID_RANGE', 'Please choose a range of 2 years or less.'); end if;

  case p_report
  when 'daily_registrations' then
    select jsonb_agg(jsonb_build_object('date', g.d, 'registrations',
             (select count(*) from profiles p where p.role = 'customer' and (p.created_at at time zone v_tz)::date = g.d)) order by g.d)
      into v_res from (select generate_series(v_from, v_to, interval '1 day')::date as d) g;

  when 'monthly_growth' then
    select jsonb_agg(jsonb_build_object('month', to_char(g.m, 'YYYY-MM'),
             'new_customers', (select count(*) from profiles p where p.role = 'customer'
                               and date_trunc('month', p.created_at at time zone v_tz) = g.m),
             'total_customers', (select count(*) from profiles p where p.role = 'customer'
                               and (p.created_at at time zone v_tz) < g.m + interval '1 month')) order by g.m)
      into v_res from (select generate_series(date_trunc('month', v_from::timestamp), date_trunc('month', v_to::timestamp), interval '1 month') as m) g;

  when 'stamps_awarded' then
    select jsonb_agg(jsonb_build_object('date', g.d,
             'stamps', (select coalesce(sum(t.stamps_awarded), 0) from stamp_transactions t where t.status = 'completed' and (t.created_at at time zone v_tz)::date = g.d),
             'transactions', (select count(*) from stamp_transactions t where t.status = 'completed' and (t.created_at at time zone v_tz)::date = g.d)) order by g.d)
      into v_res from (select generate_series(v_from, v_to, interval '1 day')::date as d) g;

  when 'rewards_redeemed' then
    select jsonb_agg(jsonb_build_object('date', g.d,
             'unlocked', (select count(*) from customer_rewards c where c.status <> 'cancelled' and (c.unlocked_at at time zone v_tz)::date = g.d),
             'redeemed', (select count(*) from redemptions r where (r.created_at at time zone v_tz)::date = g.d)) order by g.d)
      into v_res from (select generate_series(v_from, v_to, interval '1 day')::date as d) g;

  when 'top_customers' then
    select jsonb_agg(x) into v_res from (
      select p.membership_id, p.full_name, p.email,
             count(t.id) as visits, coalesce(sum(t.stamps_awarded), 0) as stamps, coalesce(sum(t.purchase_amount), 0) as spend
      from stamp_transactions t join profiles p on p.id = t.customer_id
      where t.status = 'completed' and (t.created_at at time zone v_tz)::date between v_from and v_to
      group by p.id order by stamps desc, spend desc limit 25) x;

  when 'purchase_frequency' then
    select jsonb_agg(jsonb_build_object('bucket', b.bucket, 'customers', coalesce(c.n, 0)) order by b.ord) into v_res
    from (values (1, '1 purchase'), (2, '2–3 purchases'), (3, '4–6 purchases'), (4, '7+ purchases')) b(ord, bucket)
    left join (
      select case when n = 1 then 1 when n <= 3 then 2 when n <= 6 then 3 else 4 end as ord, count(*) as n
      from (select customer_id, count(*) as n from purchases
            where (created_at at time zone v_tz)::date between v_from and v_to group by customer_id) s
      group by 1) c on c.ord = b.ord;

  when 'programme_performance' then
    select jsonb_agg(x) into v_res from (
      select lp.name, lp.is_active, lp.stamps_required,
        (select count(*) from loyalty_cards c where c.programme_id = lp.id) as cards,
        (select count(*) from loyalty_cards c where c.programme_id = lp.id and c.status = 'completed') as completed_cards,
        (select coalesce(sum(t.stamps_awarded), 0) from stamp_transactions t join loyalty_cards c on c.id = t.card_id
          where c.programme_id = lp.id and t.status = 'completed') as stamps,
        (select count(*) from customer_rewards cr join rewards r on r.id = cr.reward_id where r.programme_id = lp.id and cr.status <> 'cancelled') as rewards_unlocked,
        (select count(*) from customer_rewards cr join rewards r on r.id = cr.reward_id where r.programme_id = lp.id and cr.status = 'redeemed') as rewards_redeemed,
        (select count(*) from purchases pu where pu.programme_id = lp.id and pu.qualified) as qualifying_purchases
      from loyalty_programmes lp order by lp.created_at desc) x;

  when 'staff_activity' then
    select jsonb_agg(x) into v_res from (
      select p.full_name, p.email, p.role,
        (select count(*) from stamp_transactions t where t.staff_id = p.id and (t.created_at at time zone v_tz)::date between v_from and v_to) as stamp_transactions,
        (select coalesce(sum(t.stamps_awarded), 0) from stamp_transactions t where t.staff_id = p.id and t.status = 'completed' and (t.created_at at time zone v_tz)::date between v_from and v_to) as stamps_awarded,
        (select count(*) from redemptions r where r.staff_id = p.id and (r.created_at at time zone v_tz)::date between v_from and v_to) as redemptions
      from profiles p where p.role in ('staff', 'admin') order by stamps_awarded desc) x;

  else
    perform public._fail('UNKNOWN_REPORT', 'Unknown report.');
  end case;

  return coalesce(v_res, '[]'::jsonb);
end $$;

-- Bootstrap: make the FIRST admin. Only callable from the SQL editor
-- (execute is revoked from API roles below), so no password is hardcoded.
--   select public.promote_to_admin('you@example.com');
create or replace function public.promote_to_admin(p_email text)
returns text language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update profiles set role = 'admin', is_active = true where lower(email) = lower(btrim(p_email)) returning id into v_id;
  if v_id is null then raise exception 'No profile with email %. Register on the website first.', p_email; end if;
  insert into staff (profile_id, job_title, permissions, is_active) values (v_id, 'Owner', '{}', true)
  on conflict (profile_id) do update set is_active = true;
  insert into audit_logs (actor_id, action, entity, entity_id) values (v_id, 'admin.bootstrapped', 'profiles', v_id::text);
  return 'OK: ' || p_email || ' is now an admin.';
end $$;

-- -----------------------------------------------------------------------------
-- 7. FUNCTION PRIVILEGES
-- -----------------------------------------------------------------------------
-- Functions are executable by PUBLIC by default. Lock everything down, then
-- open only the RPCs the website calls.
revoke execute on all functions in schema public from public, anon, authenticated;

-- Needed inside RLS policies (evaluated as the calling role):
grant execute on function public.is_admin(), public.is_staff_member(), public.has_permission(text) to authenticated;

grant execute on function public.is_phone_available(text) to anon, authenticated;
grant execute on function
  public.my_access(),
  public.lookup_customer(text),
  public.award_stamps(uuid, text, numeric, text),
  public.reverse_stamp_transaction(uuid, text),
  public.request_redemption(uuid),
  public.cancel_redemption_request(uuid),
  public.lookup_voucher(text),
  public.complete_redemption(uuid, text, text),
  public.reject_redemption_request(uuid, text),
  public.cancel_customer_reward(uuid, text),
  public.grant_reward(uuid, uuid, text),
  public.issue_birthday_rewards(uuid),
  public.set_programme_active(uuid, boolean),
  public.admin_update_customer(uuid, text, text, date, boolean),
  public.admin_set_staff(text, text, text[], text),
  public.admin_update_staff(uuid, text, text[], text, boolean),
  public.admin_remove_staff(uuid),
  public.submit_survey_response(uuid, jsonb),
  public.survey_results(uuid),
  public.admin_overview(),
  public.report(text, date, date)
to authenticated;
-- NOT granted (internal / SQL-editor only): _fail, _issue_reward, new_voucher_code,
-- expire_rewards, write_audit, random_code, normalize_phone, promote_to_admin, trigger functions.

-- Default settings row.
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- Realtime: lets the customer dashboard update instantly when staff add stamps.
-- (Realtime respects RLS, so customers only receive their own card changes.)
do $$
begin
  alter publication supabase_realtime add table public.loyalty_cards;
exception
  when duplicate_object then null;   -- already added
  when undefined_object then null;   -- publication missing (non-Supabase Postgres)
end $$;
