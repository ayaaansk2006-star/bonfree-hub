# BONFREE v2 — Go-live guide

You already have the Supabase project (`iqqbozjurbgqcitaouyt`, Mumbai) and the Vercel project `bonfree-hub`.
v2 is on the git branch **`dev/v2-streetwear-loyalty`**. `main` holds the previous site.

---

## 1. Upgrade the database (5 min)

1. **Back up first:** Supabase → Database → Backups (or `npx supabase db dump`).
2. Supabase → SQL Editor → New query → paste **all of `supabase/schema.sql`** → Run.
   It is idempotent and upgrades in place: existing customers, cards, stamps, purchases and vouchers are kept;
   phone numbers are converted to `+91…`; every card gets a QR token.
3. New query → paste `supabase/seed.sql` → Run (adds website texts and starter drops/collections only if empty).
4. Verify: run `supabase/tests/loyalty_v2_tests.sql` and `supabase/tests/security_tests.sql`.
   Each must end with `✅ … PASSED`. Both roll back — no test data is left.
5. Storage: the schema creates a public bucket **`media`** for image uploads. If the notice says it was skipped,
   create it manually (Storage → New bucket → `media`, public, 3 MB, image types).

> Re-running `schema.sql` later is always safe.

## 2. Auth settings (staff only)

Customers no longer have accounts. In Supabase → Authentication:
- **Disable new user sign-ups** (Sign In / Providers → "Allow new users to sign up" = off). Staff are added by you (step 4).
- URL Configuration → Redirect URLs: add `https://<your-domain>/admin/reset-password.html*`.
- Connect SMTP (Emails → SMTP) so staff password-reset emails arrive. `mailer_autoconfirm` can then be turned off.

## 3. Deploy

Preview first (does not touch the live site):
```bash
npx vercel@latest deploy            # preview URL
npx vercel@latest deploy --prod     # when happy
```
Do the database upgrade (step 1) **before** the production deploy — the new site needs the v2 functions.
(The old site keeps working on the upgraded database.)

## 4. Admin, staff, store details

- Your admin account still works: `/admin/login.html`.
- Add staff: Admin → **Staff Management** → **+ Add staff member** → *Create a new login* → name, email, password (or generate one), role, permissions → the login works immediately; copy the details to give them.
  **Password** on a staff row sets a new password. Typical till staff: *Scan QR & award stamps*, *Process reward redemptions*, *View customers*. They land on the **Staff desk** (`/staff`).
  This uses the Supabase Edge Function `supabase/functions/staff-admin` (deployed; redeploy with
  `npx supabase@latest functions deploy staff-admin --remote=iqqbozjurbgqcitaouyt --use-api --yes`). Only admins can call it; the service key stays on Supabase's server.
- Admin → **Settings**: store name, address, hours, phone, **Google review link**, **Google Maps link**, **Instagram**, **WhatsApp**, latitude/longitude.
- Admin → **Stamp Card Rules**: 10 slots, minimum spend (seed: ₹1,000), stamps per purchase / per amount, cooldown.
- Admin → **Rewards**: milestones (seed: 5 stamps = 10 % voucher, 10 stamps = 15 % off), expiry, conditions.
- Admin → **Website Content**: hero texts, about, announcement bar, drops & collections, photo upload.
- Admin → **Store QR Codes**: set the base URL to your real domain → download PNGs / print A4 posters for counter, entrance, bags, receipts.

## 5. Launch checklist

- [ ] Both SQL test files pass in Supabase
- [ ] Settings filled in (Google review link, Instagram, address)
- [ ] Rules + rewards reviewed
- [ ] On a phone: scan the printed counter QR → enter number → card created
- [ ] Staff phone over **https**: `/staff/` → Scan the customer QR → receipt + amount → stamp appears on the customer phone within ~15 s
- [ ] Same receipt again → refused
- [ ] Second phone with the same number → 6-digit code → approve on Staff desk → card opens
- [ ] 5th stamp → reward unlocks → Redeem on Staff desk
- [ ] Review page → rating saved → Admin → Customer Feedback
- [ ] Add to home screen on Android & iPhone
- [ ] Privacy policy & terms reviewed for your business

## Everyday use

- **Till:** `/staff/` → Scan customer QR (or type their number / last 4 digits) → receipt number + amount → **Verify & award**. Redeem rewards on the same screen.
- **New phone / lost phone:** search the number → "New phone waiting" → type the code from the customer's screen (tick "sign out other phones" for a lost phone).
- **Mistakes:** Admin → Transactions → Reverse (admins, with reason, logged).

## Troubleshooting

| Problem | Fix |
|---|---|
| Card page says "service offline" or functions not found | Run `schema.sql` (step 1). |
| Camera won't start on Staff desk | Must be https; allow camera permission; use search meanwhile. |
| "Too many attempts" | Rate limit window (10–60 min). Normal shoppers never hit it. |
| Customer changed number | Admin → Customers → Edit → new number (old phones stay trusted for that card). |
