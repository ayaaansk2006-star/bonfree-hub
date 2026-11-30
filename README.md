# BONFREE — Streetwear store & digital stamp card (v2)

A bright, mobile-first streetwear website whose main job is a **QR-based digital loyalty card** for the physical store.
Vanilla HTML/CSS/JS on Vercel + Supabase (PostgreSQL, Row Level Security, Auth for staff only).

**To go live, follow [`SETUP.md`](SETUP.md).** Screenshots: [`docs/screenshots/`](docs/screenshots).

## Customer journey (no login, no signup, no app)

1. Customer scans a **store QR** (counter, entrance, bag, receipt…) → `scan.html?src=counter` (scan is counted; it **never** adds stamps).
2. Taps **My stamp card** and enters their **mobile number**.
   - New number → card created instantly; this phone is remembered (trusted device).
   - Known number on a trusted phone → card opens.
   - Known number on a **new** phone → a 6-digit code is shown; staff confirm it at the counter (lightweight ownership check, no SMS cost). Until then nothing but the masked number is revealed.
3. After paying, staff scan the card's **membership QR** (or search the number), enter the **receipt number + amount** → the database works out the stamps.
4. Stamps animate onto the card live; milestones unlock rewards with confetti; staff redeem rewards from the same screen.

## Pages

| Public | Staff / admin |
|---|---|
| `index.html` Home (hero + quick card entry, how it works, drops, collections, offers, review CTA, about, location, Instagram) | `staff/` **Staff desk** — scan QR, search by mobile/last 4, create card, approve new phone, award stamps by receipt, redeem rewards, recent transactions |
| `card.html` Digital stamp card · `rewards.html` My rewards | `admin/dashboard.html` live overview & charts |
| `offers.html` Exclusive offers (public + members-only) | Customers (phones, devices, history), Stamp card rules, Rewards, Transactions, Redemptions, Purchases |
| `drops.html` Latest drops & collections (browse only, no e-commerce) | Offers & campaigns, **Website content** (texts, drops, collections, image upload), **Store QR codes** (PNG + A4 poster), **Customer feedback** |
| `review.html` 5-star feedback + Google review link (no gating, no rewards) | Analytics, Reports & CSV exports, Staff management, **Audit log**, Settings |
| `about.html`, `contact.html` (location, hours, WhatsApp, Instagram), `scan.html` (QR landing), `privacy.html`, `terms.html`, `404.html`, `offline.html` | `admin/login.html`, `admin/forgot-password.html`, `admin/reset-password.html` (staff only) |

PWA: `manifest.webmanifest`, `sw.js` (offline shell; live data never cached), install prompt / iOS instructions.

## Security model

| Concern | How |
|---|---|
| Customer identity | Mobile number, canonicalised to `+91XXXXXXXXXX`; `UNIQUE` + advisory lock → never two cards for one number. |
| Device trust | Random 256-bit token in the browser; the DB stores only its SHA-256 hash. New phones for an existing number need a staff-confirmed 6-digit code (10 tries / 15 min). Customers can sign a phone out; staff can revoke phones. |
| Membership QR | `BONFREEHUB:CARD:<random token>`, unrelated to the phone number; customers can regenerate it (old screenshots stop working). Only signed-in staff can look it up. |
| Store QR | Opens the website only. Counted for statistics, never awards anything. |
| Stamps & rewards | Only `SECURITY DEFINER` functions with permission checks can change them. Stamp count is computed on the server. Unique receipt number, cooldown, minimum spend, per-transaction cap, row locks, single-use vouchers. |
| Anonymous endpoints | `card_open`, `card_get`, `card_link_status`, `card_forget`, `card_rotate_qr`, `submit_feedback`, `log_qr_scan`, `public_programme` — input-validated and **rate limited** in the database (per hashed IP, number, device). |
| Privacy | Phones masked on customer screens, staff lists and exports; IPs stored only as salted hashes; no names/emails/passwords for customers. |
| Staff | Supabase Auth email/password, roles + 11 fine-grained permissions enforced in RLS and every function; full audit log. |
| Secrets | Only the public anon key is in the browser. Strict CSP in `vercel.json`. |

## Project structure

```
index card rewards offers drops review about contact scan privacy terms 404 offline .html
staff/index.html                 Staff desk
admin/                           Admin panel (21 pages)
css/  bf.css (design system) · site.css · card.css · staff.css · admin.css
js/   config · supabase · layout · main · auth (form helpers) · card-core · card-page · rewards-page
      content · home · drops-page · offers-page · review-page · scan-page · staff-desk · pwa · admin.js · admin/*
assets/brand (logo, emblem, og-image) · assets/icons (PWA) · assets/images (photography)
supabase/schema.sql (single idempotent schema, upgrades v1 in place) · seed.sql
supabase/tests/security_tests.sql (29 checks) · loyalty_v2_tests.sql (21 checks) · browser/ (e2e harness)
manifest.webmanifest · sw.js · sitemap.xml · robots.txt · vercel.json
```

## Testing (all run locally, see `supabase/tests/browser/`)

- **Database** (PGlite = real PostgreSQL 16): fresh install, re-run idempotency, and **upgrade of a v1 database with existing customers/stamps** — all data preserved; 29 legacy + 21 v2 security/logic checks pass.
- **Browser end-to-end** (headless Chromium against a PostgREST-compatible server running the real `schema.sql`): customer journey 36/36, staff desk + admin 42/42.

## Brand note

The logo artwork reads **“The Bornfree Hub”** while the site name is **BONFREE**. The store name is editable in Admin → Settings.
