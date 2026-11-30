import { browser, sleep } from "./cdp.mjs";
const B = "http://127.0.0.1:8790/";
const S = "/tmp/bfh-shots/";
let pass = 0, fail = 0;
const check = (n, ok, x = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + n + (x ? " — " + x : "")); };
const sql = async (q) => (await fetch(B + "__sql", { method: "POST", body: q })).json();
for (let i = 0; i < 60; i++) { try { if ((await fetch(B)).ok) break; } catch {} await sleep(500); }

// seed some customer activity through the real public API
await fetch(B + "rest/v1/rpc/card_open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_phone: "9988776655", p_device_token: null, p_device_label: "Seed", p_source: "qr" }) });
await fetch(B + "rest/v1/rpc/submit_feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_rating: 4, p_comment: "Great hoodies, friendly staff", p_source: "qr", p_client: "seedclient01" }) });
for (const s of ["counter", "counter", "bag", "entrance"]) await fetch(B + "rest/v1/rpc/log_qr_scan", { method: "POST", headers: { "content-type": "application/json", "x-test-ip": "198.51.100." + Math.floor(Math.random() * 200) }, body: JSON.stringify({ p_source: s, p_visitor: "v" + Math.random().toString(36).slice(2, 12) }) });

const b = await browser(9371);
async function login(email, pw, next = "") {
  await b.clearStorage("http://127.0.0.1:8790");
  await b.go(B + "admin/login.html" + next, 800);
  await b.type("#a-email", email); await b.type("#a-password", pw);
  await b.click("#admin-login-form [type=submit]");
  await sleep(1800);
}

// ---------- TILL STAFF on a phone ----------
await b.viewport(390, 844, true);
await login("till@bonfree.test", "Till#2026");
check("till-only staff land on Staff desk after login", await b.waitFor("location.pathname.endsWith('/staff/')", 5000), await b.ev("location.pathname"));
await b.waitFor("!!document.querySelector('#who strong')");
await b.shot(S + "staff-desk-empty.png");
// search unknown number → create card
await b.type("#q", "9000011111"); await b.click("#search-form button");
check("unknown number offers 'create card'", await b.waitFor("!!document.querySelector('#create-card')"));
await b.click("#create-card");
check("card created and opened in panel", await b.waitFor("!!document.querySelector('#award-form')"));
// award
await b.ev("document.querySelector('#ref').value='';document.querySelector('#amt').value=''"); await b.type("#ref", "inv-5001"); await b.type("#amt", "1800");
await b.click("#award-form [type=submit]");
check("award shows +1 result", await b.waitFor("/\\+1/.test(document.querySelector('#award-result')?.textContent || '')"));
await sleep(500);
await b.shot(S + "staff-desk-awarded.png");
// duplicate
await b.ev("document.querySelector('#ref').value='';document.querySelector('#amt').value=''"); await b.type("#ref", "INV-5001"); await b.type("#amt", "1800");
await b.click("#award-form [type=submit]");
check("duplicate receipt refused in UI", await b.waitFor("/already been recorded/.test(document.querySelector('#award-result')?.textContent || '')"));
// below minimum
await b.ev("document.querySelector('#ref').value='';document.querySelector('#amt').value=''"); await b.type("#ref", "INV-5002"); await b.type("#amt", "300");
await b.click("#award-form [type=submit]");
check("below-minimum purchase recorded without stamp", await b.waitFor("/no stamp/i.test(document.querySelector('#award-result')?.textContent || '')"));
// 4 more to hit 5 → reward
for (let i = 3; i <= 6; i++) {
  await b.ev("document.querySelector('#ref').value='';document.querySelector('#amt').value=''"); await b.type("#ref", "INV-500" + i); await b.type("#amt", "1500");
  await b.click("#award-form [type=submit]");
  await b.waitFor("document.querySelector('#award-result .big')?.textContent === '+1' && !document.querySelector('#award-form [type=submit]').disabled", 6000);
  await sleep(300);
}
check("reward appears for redemption", await b.waitFor("!!document.querySelector('[data-redeem]')"));
await b.click("[data-redeem]");
await b.click("#rd-go");
check("reward redeemed", await b.waitFor("!document.querySelector('[data-redeem]') && /No rewards ready/.test(document.querySelector('#rewards').textContent)"));
const red = await sql("select count(*)::int n from redemptions");
check("DB: redemption recorded", red[0][0].n === 1);
// device approval: phone opens card for seeded number from another device
const r = await (await fetch(B + "rest/v1/rpc/card_open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_phone: "9988776655", p_device_token: null, p_device_label: "iPhone / Safari", p_source: "web" }) })).json();
await b.ev("document.querySelector('#q').value=''");
await b.type("#q", "6655"); await b.click("#search-form button");
check("last-4 search finds card with pending phone", await b.waitFor("!!document.querySelector('[data-approve]')"));
await b.shot(S + "staff-desk-approve.png");
await b.type("[data-approve] input[name=code]", r.link_code);
await b.click("[data-approve] button[type=submit]");
check("staff approves phone with code", await b.waitFor("!document.querySelector('[data-approve]')"));
const st = await (await fetch(B + "rest/v1/rpc/card_link_status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_device_token: r.device_token }) })).json();
check("approved phone can now open the card", st.status === "ok");
check("recent transactions list filled", await b.ev("document.querySelectorAll('#recent li').length >= 5"));
var errs = b.errors.filter((e) => !/rpc\/award_stamps/.test(e)); check("no JS errors (staff desk; expected 400 for refused receipts ignored)", errs.length === 0, errs.join(" | "));
// till staff blocked from admin-only pages
await b.go(B + "admin/staff.html", 1500);
check("till staff blocked from Staff Management", await b.ev("!!document.querySelector('.state-page')"));
await b.go(B + "admin/feedback.html", 1500);
check("till staff blocked from Feedback", await b.ev("!!document.querySelector('.state-page')"));

// ---------- OWNER (admin) on desktop ----------
await b.viewport(1440, 900, false);
await login("owner@bonfree.test", "Owner#2026");
check("admin lands on overview", await b.waitFor("location.pathname.endsWith('dashboard.html')", 5000));
await b.waitFor("!!document.querySelector('#stamps-chart svg')", 6000);
await sleep(1500);
await b.shot(S + "admin-dashboard.png", true);
const pages = ["customers", "loyalty", "rewards", "stamps", "redemptions", "purchases", "campaigns", "content", "qr-codes", "feedback", "surveys", "analytics", "reports", "staff", "audit", "settings"];
for (const p of pages) {
  await b.go(B + "admin/" + p + ".html", 1800);
  const ok = await b.ev("!document.querySelector('.state-page') && !!document.querySelector('.admin-topbar h1')");
  const tblErr = await b.ev("[...document.querySelectorAll('.dt-empty')].filter(e=>e.style.color).map(e=>e.textContent).join(' | ')");
  check("admin/" + p + " renders", ok && !tblErr && b.errors.length === 0, tblErr + " " + b.errors.join(" | "));
  if (["customers", "content", "qr-codes", "feedback", "reports", "audit", "campaigns"].includes(p)) { await sleep(600); await b.shot(S + "admin-" + p + ".png"); }
}
// customer detail shows phones tab
await b.go(B + "admin/customers.html", 1800);
await b.ev("[...document.querySelectorAll('#customers-table tbody tr.is-clickable')].find(t=>t.textContent.includes('6655')).click()");
check("customer detail opens", await b.waitFor("!!document.querySelector('.a-modal [data-sub=devices]')"));
await b.click(".a-modal [data-sub=devices]");
await sleep(300);
check("phones tab lists devices", await b.ev("document.querySelector('[data-sub-panel]').textContent.includes('iPhone / Safari')"));
await b.shot(S + "admin-customer-detail.png");
// content edit → public site
await b.go(B + "admin/content.html", 1500);
await b.click("[data-edit-block=home]");
await b.ev("document.querySelector('.a-modal [name=kicker]').value=''");
await b.type(".a-modal [name=kicker]", "Winter drop is live");
await b.click(".a-modal [data-submit]");
await sleep(1200);
await b.go(B + "index.html", 1500);
check("content edit shows on home page", (await b.ev("document.querySelector('[data-content=\"home.kicker\"]').textContent")) === "Winter drop is live");
// offer creation → offers page
await b.go(B + "admin/campaigns.html", 1500);
await b.click("#new-campaign");
await b.type(".a-modal [name=title]", "Double stamps weekend");
await b.ev("document.querySelector('.a-modal [name=campaign_type]').value='loyalty_offer'");
await b.ev("document.querySelector('.a-modal [name=stamp_multiplier]').value='2'");
await b.type(".a-modal [name=badge]", "2× stamps");
await b.click(".a-modal [data-submit]");
await sleep(1200);
await b.go(B + "offers.html", 1800);
check("new public offer appears on Offers page", await b.ev("document.querySelector('#offers-public').textContent.includes('Double stamps weekend')"));
await b.shot(S + "offers-live.png");
// reports run
await b.go(B + "admin/reports.html?report=qr_sources", 2000);
check("QR-by-location report has rows", await b.ev("document.querySelectorAll('#report-output tbody tr').length >= 3"));
// QR page tiles render
await b.go(B + "admin/qr-codes.html", 2500);
check("store QR tiles generated", await b.ev("document.querySelectorAll('.qr-tile canvas').length >= 6"));
check("store QR points to scan page", await b.ev("document.querySelector('.qr-tile .url').textContent.includes('/scan.html?src=counter')"));
// viewer (view_reports only)
await login("viewer@bonfree.test", "View#2026");
await b.go(B + "admin/dashboard.html", 2000);
check("reports-only staff see overview numbers", await b.ev("document.querySelectorAll('.stat-card__value').length >= 8"));
await b.go(B + "admin/customers.html", 1200);
check("reports-only staff blocked from customers", await b.ev("!!document.querySelector('.state-page')"));
console.log(`\n${pass} passed, ${fail} failed`);
b.close();
process.exit(fail ? 1 : 0);
