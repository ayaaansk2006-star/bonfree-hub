# BONFREE-HUB — Digital Loyalty & Rewards Platform

Vanilla HTML/CSS/JavaScript frontend + Supabase (Auth, PostgreSQL, Row Level Security, server-side functions).

**To go live, follow [`SETUP.md`](SETUP.md).**

## Run locally

```bash
python3 -m http.server 8765      # then open http://localhost:8765
```

Without Supabase credentials in `js/config.js` the public site runs in clearly-labelled **demo mode** (sample data, nothing saved) and the admin panel shows a "connect Supabase" screen.

## What's included

**Public site** — Home, About, Loyalty Club / How it works, Contact, Privacy, Terms.
**Customers** — register, login, logout, forgot/reset password, dashboard with digital stamp card, QR code (full-screen mode for the till), progress, next reward, vouchers + redemption requests, member offers, surveys, stamp / purchase / reward history, profile & password.
**Admin panel** (`/admin/`) — Overview, Customers, Loyalty Programmes, QR Scanner, Stamp Transactions, Rewards & vouchers, Redemptions, Purchase Records, Staff Management + activity log, Campaigns, Surveys (builder + results), Analytics, Reports (CSV), Settings. Search, filters, sorting, pagination and CSV export on every management table.

## Architecture & security

| Concern | How it's handled |
|---|---|
| Secrets | Only the public **anon** key is in the browser. No service-role key is used anywhere. |
| Customer data isolation | RLS: customers can read only their own rows. |
| Stamp manipulation | No API role can write stamps, cards, purchases, vouchers or redemptions. Only `SECURITY DEFINER` functions can, after permission checks. |
| Stamp count | Calculated **on the server** from the programme rules; the browser never sends a stamp count. |
| Duplicate stamps | Unique receipt number (DB constraint) + one stamp transaction per purchase + configurable cooldown. |
| Race conditions | `award_stamps` locks the customer row; redemption locks the voucher row; reward limits lock the reward row. All in one transaction. |
| Double redemption | Status check under row lock + `UNIQUE(redemptions.customer_reward_id)`. |
| Staff permissions | `staff.permissions` checked inside every function and RLS policy; UI hides what you can't use. |
| Audit | `audit_logs` records registrations, awards, reversals, redemptions, staff changes and config edits. |
| XSS | All database text is escaped (`BF.esc`) before rendering; no inline scripts; strict CSP in `vercel.json`. |
| CSV injection | Exported cells starting with `= + - @` are neutralised. |
| Open redirects | `?next=` only accepts local `*.html` page names. |
| Admin bootstrap | No hard-coded passwords — `promote_to_admin()` is executable only from the SQL editor. |

### Server-side functions (in `supabase/schema.sql`)

`award_stamps`, `lookup_customer`, `reverse_stamp_transaction`, `request_redemption`, `cancel_redemption_request`, `lookup_voucher`, `complete_redemption`, `reject_redemption_request`, `cancel_customer_reward`, `grant_reward`, `issue_birthday_rewards`, `set_programme_active`, `admin_update_customer`, `admin_set_staff`, `admin_update_staff`, `admin_remove_staff`, `submit_survey_response`, `survey_results`, `admin_overview`, `report`, `my_access`, `is_phone_available`, `promote_to_admin` (SQL editor only).

## Project structure

```
index.html about.html loyalty.html contact.html privacy.html terms.html
login.html register.html forgot-password.html reset-password.html customer-dashboard.html
admin/      login + 14 admin pages
css/        style.css (design system) · landing · auth · customer · admin · responsive
js/         config.js (your Supabase URL + anon key) · supabase.js · layout.js · main.js
            auth.js · customer.js · loyalty.js · qr-generator.js · home.js · contact.js
            admin.js (admin core: shell, permissions, data tables, forms, CSV, charts)
js/admin/   one script per admin page
supabase/   schema.sql · seed.sql · tests/security_tests.sql
vercel.json security headers · robots.txt
```

## Testing

- `supabase/tests/security_tests.sql` — 29 database security/logic checks; rolls back afterwards. Verified passing on real PostgreSQL (PGlite) with a Supabase-style auth stub, plus 23 extra checks of every report, admin view and RPC. Run it once more in your Supabase project.
- The frontend was tested with automated headless-browser runs (demo mode and a mocked live backend): every page, forms, validation, permissions-based navigation, scanner flow, CSV export, mobile layouts at 390px.

## Production status

All features are built. Before you call it production-ready: run the SQL security tests against your real Supabase project and complete the launch checklist in `SETUP.md` (real email delivery, camera scanning on a staff phone over HTTPS, domain).
