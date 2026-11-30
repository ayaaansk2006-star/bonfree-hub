# BONFREE-HUB — Go-live guide

Follow these steps in order. Total time: about 30–45 minutes.
You need: a free [Supabase](https://supabase.com) account and a free [Vercel](https://vercel.com) account.

---

## 1. Create the Supabase project (5 min)

1. Supabase Dashboard → **New project**. Pick a region close to your store. Save the database password somewhere safe (you won't need it in the website).
2. Wait until the project finishes setting up.

## 2. Create the database (5 min)

1. Supabase → **SQL Editor** → **New query**.
2. Open `supabase/schema.sql`, copy **everything**, paste, click **Run**. It should finish with "Success".
3. New query → paste `supabase/seed.sql` → **Run**. This creates the default *Signature Club* programme (10 stamps, £20 minimum, 30-minute cooldown) and three rewards. You can change all of this later in the admin panel.
4. **Verify security (recommended):** new query → paste `supabase/tests/security_tests.sql` → **Run**.
   Open the **Messages / Notices** output. You should see ~30 lines starting with `PASS:` and finally
   `✅ ALL TESTS PASSED`. The script rolls back, so it leaves no test data. If any line says `FAIL:`, stop and fix it before going live.

## 3. Configure authentication (5 min)

Supabase → **Authentication**:

- **Sign In / Providers → Email**: enabled. Keep **Confirm email** ON (recommended).
- **URL Configuration**:
  - *Site URL*: your website address, e.g. `https://bonfree-hub.com`
  - *Redirect URLs*: add
    `https://bonfree-hub.com/login.html*`
    `https://bonfree-hub.com/reset-password.html*`
    (and your `https://<project>.vercel.app/...` equivalents while testing)
- **Policies / Passwords** (if available on your plan): minimum length 8.
- **Emails → SMTP** (before launch): connect your own email sender (e.g. Resend, Postmark, Brevo). Supabase's built-in sender is rate-limited and meant only for testing.

## 4. Connect the website to Supabase (2 min)

Supabase → **Project Settings → API**. Copy:
- **Project URL**
- **anon / public** key (NOT the `service_role` key — never put that anywhere in the website)

Open `js/config.js` and replace:

```js
SUPABASE_URL: "https://YOUR_PROJECT_REF.supabase.co",
SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
```

The demo banner disappears and real accounts start working.

## 5. Deploy to Vercel (5 min)

1. Put this folder in a GitHub repository (or use `npx vercel` from the folder).
2. Vercel → **Add New → Project** → import the repository.
   Framework preset: **Other**. Build command: *none*. Output directory: `./` (root).
3. Deploy. `vercel.json` adds the security headers (CSP, HSTS, no framing, camera allowed only on this site).

## 6. Create your admin account (2 min)

1. On the live website, click **Join Now** and register with the email you'll use as owner. Confirm the email.
2. Supabase → SQL Editor → run:

```sql
select public.promote_to_admin('your-email@example.com');
```

3. Go to `https://your-site/admin/login.html` and sign in. 🎉

> There are **no hard-coded admin passwords** anywhere. `promote_to_admin` can only be run from the SQL editor.

## 7. Add staff (per person, 1 min)

1. The staff member registers on the website (or you add them in Supabase → Authentication → Users → **Add user**).
2. Admin panel → **Staff Management → Add staff member** → enter their email, role and permissions.

| Permission | Lets them… |
|---|---|
| Scan QR & award stamps | Use the scanner, record purchases |
| Process reward redemptions | Complete vouchers in store |
| View customers | Search members, view history |
| Edit / deactivate customers | Change member details |
| Manage loyalty programmes / rewards / campaigns / surveys | Configure those areas |
| View analytics & reports | Overview stats, analytics, CSV reports |

A typical till worker needs only the first three.

## 8. Connect your domain (10 min)

1. Vercel → Project → **Settings → Domains** → add `bonfree-hub.com` and `www.bonfree-hub.com`.
2. At your domain registrar, create the DNS records Vercel shows (usually an `A` record to `76.76.21.21` and a `CNAME` for `www` to `cname.vercel-dns.com`).
3. Wait for HTTPS to be issued (minutes, sometimes up to an hour).
4. Update Supabase **Site URL** and **Redirect URLs** (step 3) to the final domain.

## 9. Before you announce it — launch checklist

- [ ] `security_tests.sql` shows ✅ ALL TESTS PASSED
- [ ] Store details set in **Admin → Settings** (currency, time zone, address, email, phone)
- [ ] Programme rules and rewards reviewed in the admin panel
- [ ] Custom SMTP connected; sign-up confirmation and password-reset emails arrive
- [ ] Register a test customer on a phone → QR shows on "My Card"
- [ ] Staff phone: open `/admin/scanner.html` over **https**, allow the camera, scan the test QR, award stamps with a receipt number
- [ ] Try the same receipt number again → it must be refused
- [ ] Customer dashboard updates; at 5 stamps a voucher appears; redeem it at the till
- [ ] Privacy Policy & Terms reviewed by someone qualified for your country
- [ ] Replace stock photos with your own (optional)
- [ ] Supabase → **Database → Backups**: confirm backups are enabled on your plan

## Everyday use

- **At the till:** Admin → QR Scanner → Start camera → scan → type receipt number + amount → Award.
  No camera? Use *Manual lookup* with the customer's phone, email or membership ID.
- **Redemptions:** customer taps *Redeem in store*, shows the voucher code → Admin → Redemptions → Complete.
- **Birthday rewards:** once a month, Admin → Rewards → *Issue birthday rewards* (safe to click more than once).
- **Mistakes:** Admin → Stamp Transactions → *Reverse* (admins only, with a reason; it's logged).

## Troubleshooting

| Problem | Fix |
|---|---|
| Camera doesn't start | The page must be on `https://`. Allow camera permission in the browser. Use Manual lookup meanwhile. |
| "The database tables have not been created yet" | Run `schema.sql` (step 2). |
| Admin login says "does not have staff access" | Run `promote_to_admin` (step 6) or grant access in Staff Management. |
| Confirmation email link goes to the wrong site | Fix Site URL / Redirect URLs (step 3). |
| Customers don't receive emails | Configure custom SMTP (step 3). |
