import { browser, sleep } from "./cdp.mjs";
const B = "http://127.0.0.1:8790/";
const S = "/tmp/bfh-shots/";
let pass = 0, fail = 0;
const check = (n, ok, x = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + n + (x ? " — " + x : "")); };
const sql = async (q) => (await fetch(B + "__sql", { method: "POST", body: q })).json();
const asStaff = (q) => sql(`begin; select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002"}',true); set local role authenticated; ${q}; commit;`);
const PHONE = "91234 00001", CANON = "+919123400001";

for (let i = 0; i < 40; i++) { try { if ((await fetch(B)).ok) break; } catch {} await sleep(500); }
const a = await browser(9361);
await a.clearStorage("http://127.0.0.1:8790");
await a.viewport(390, 844, true);
await a.go(B + "card.html", 1500);
check("entry screen shown for new visitor", await a.ev("!!document.querySelector('#phone-form')"));
await a.shot(S + "card-entry.png");
// invalid number
await a.type("#phone-input", "12345");
await a.click("#phone-form button[type=submit]");
await sleep(300);
check("client-side validation message", /10 digits/.test(await a.ev("document.querySelector('#phone-error').textContent")));
await a.ev("document.querySelector('#phone-input').value=''");
await a.type("#phone-input", PHONE);
await a.click("#phone-form button[type=submit]");
check("card created + welcome celebration", await a.waitFor("!!document.querySelector('.celebrate')"));
await sleep(900);
await a.shot(S + "card-welcome.png");
await a.click(".modal [data-close]");
check("card shows 0 stamps", await a.ev("document.querySelector('.stamp-card__count').textContent.startsWith('0')"));
check("phone masked on card", await a.ev("document.querySelector('.who strong').textContent") === "+91 ••••• •0001");
check("full number not in page", !(await a.ev("document.body.innerText.includes('9123400001')")));
check("membership QR rendered", await a.ev("!!document.querySelector('#qr canvas, #qr img')"));
const db1 = await sql(`select count(*)::int n from profiles where phone='${CANON}'`);
check("DB: exactly one card row", db1[0][0].n === 1);
await a.shot(S + "card-empty.png");

// Staff awards 5 purchases (min 1000 in seed programme)
for (let i = 1; i <= 4; i++) await asStaff(`select public.award_stamps((select id from profiles where phone='${CANON}'),'INV-T${i}',1500,null)`);
const dup = await asStaff(`select public.award_stamps((select id from profiles where phone='${CANON}'),'inv-t1',1500,null)`).catch(() => null);
const dupRow = await sql(`select count(*)::int n from purchases where purchase_reference='INV-T1'`);
check("duplicate receipt not recorded twice", dupRow[0][0].n === 1);
await a.go(B + "card.html", 2500);
check("returning visit opens card directly (trusted device)", await a.ev("!!document.querySelector('.stamp-card') && !document.querySelector('#phone-form')"));
check("4 stamps animate in", await a.ev("document.querySelectorAll('.slot--on').length === 4 && document.querySelectorAll('.slot--new').length === 4"));
check("+4 stamps toast", await a.waitFor("[...document.querySelectorAll('.toast')].some(t=>/\\+4 stamp/.test(t.textContent))", 3000));
await sleep(1500);
await a.shot(S + "card-4stamps.png");
// 5th stamp → reward unlock via live polling
await asStaff(`select public.award_stamps((select id from profiles where phone='${CANON}'),'INV-T5',2000,null)`);
check("live refresh shows reward celebration (≤20s)", await a.waitFor("!!document.querySelector('.celebrate') && /Reward unlocked/.test(document.querySelector('.celebrate').textContent)", 22000));
await sleep(1200);
await a.shot(S + "card-reward.png");
await a.click(".modal [data-close]");
check("reward ticket with voucher code", await a.ev("document.querySelectorAll('.ticket .voucher-code').length === 1"));
await a.ev("window.scrollTo(0, document.querySelector('.tickets').getBoundingClientRect().top + scrollY - 80)");
await sleep(400);
await a.shot(S + "card-tickets.png");
// full screen QR
await a.click("[data-qr].btn");
check("full-screen QR opens", await a.waitFor("!!document.querySelector('.qr-full canvas, .qr-full img')"));
await a.shot(S + "card-qrfull.png");
await a.click(".qr-full button");
// Desktop view
await a.viewport(1440, 900, false);
await a.go(B + "card.html", 2000);
await a.ev("document.querySelectorAll('.slot--new').forEach(s=>s.classList.remove('slot--new'))");
await a.shot(S + "card-desktop.png");
check("no JS errors (card)", a.errors.length === 0, a.errors.join(" | "));
// rewards page
await a.go(B + "rewards.html", 2000);
check("rewards page lists the voucher", await a.ev("document.querySelectorAll('#rewards-root .ticket').length === 1"));
await a.shot(S + "rewards-desktop.png");

// ---- Second phone: same number → verification by staff code
const b = await browser(9362);
await b.clearStorage("http://127.0.0.1:8790");
await b.viewport(390, 844, true);
await b.go(B + "card.html", 1500);
await b.type("#phone-input", "+91 91234-00001");
await b.click("#phone-form button[type=submit]");
check("new device asked to verify", await b.waitFor("!!document.querySelector('.code-digits')"));
check("no card data leaked to unverified device", !(await b.ev("!!document.querySelector('.stamp-card') || document.body.innerText.includes('BFH-')")));
await sleep(600);
await b.shot(S + "card-verify.png");
const code = await b.ev("[...document.querySelectorAll('.code-digits span')].map(s=>s.textContent).join('')");
const bad = await asStaff(`select public.staff_approve_device((select id from profiles where phone='${CANON}'), '${code === "000000" ? "111111" : "000000"}', false)`);
check("wrong code rejected", JSON.stringify(bad).includes("invalid_code"));
await asStaff(`select public.staff_approve_device((select id from profiles where phone='${CANON}'), '${code}', false)`);
check("phone 2 opens card automatically after staff approval", await b.waitFor("!!document.querySelector('.stamp-card')", 10000));
check("phone 2 sees same 5 stamps", await b.ev("document.querySelectorAll('.slot--on').length === 5"));
// Not you? → forget
await b.click("#not-me");
await b.click("#do-forget");
check("forget returns to entry", await b.waitFor("!!document.querySelector('#phone-form')"));
const devs = await sql(`select status, count(*)::int n from customer_devices group by status order by status`);
console.log("devices:", JSON.stringify(devs[0]));
check("no JS errors (phone 2)", b.errors.length === 0, b.errors.join(" | "));

// ---- Home / scan / review / offers / drops
await b.go(B + "scan.html?src=counter", 1500);
const scans = await sql(`select source, count(*)::int n from qr_scans group by source`);
check("scan landing logs store QR scan", JSON.stringify(scans[0]).includes("counter"));
await b.shot(S + "scan.png");
const stampsBefore = await sql(`select coalesce(sum(stamps_awarded),0)::int n from stamp_transactions`);
await b.go(B + "scan.html?src=counter", 800);
const stampsAfter = await sql(`select coalesce(sum(stamps_awarded),0)::int n from stamp_transactions`);
check("scanning store QR never adds stamps", stampsBefore[0][0].n === stampsAfter[0][0].n);
await b.go(B + "review.html", 1200);
await b.click("[type=submit]");
check("review requires a star", /Tap a star/.test(await b.ev("document.querySelector('#review-form .field__error').textContent")));
await b.click("label[for=r2]");
await b.type("#fb-comment", "Fitting rooms were busy");
await b.shot(S + "review.png");
await b.click("[type=submit]");
check("low rating still gets thanks + Google link (no gating)", await b.waitFor("!!document.querySelector('.thanks') && !!document.querySelector('.thanks a[href*=\"g.page\"]')"));
await b.shot(S + "review-thanks.png");
const fb = await sql(`select rating, comment from feedback`);
check("feedback stored", fb[0].some((r) => r.rating === 2));
for (const p of ["offers.html", "drops.html", "about.html", "contact.html", "privacy.html", "terms.html", "index.html"]) {
  await b.go(B + p, 1200);
  check("page ok: " + p, b.errors.length === 0, b.errors.join(" | "));
}
await b.go(B + "drops.html", 1500);
await b.shot(S + "drops.png");
await b.go(B + "offers.html", 1500);
await b.shot(S + "offers.png");
console.log(`\n${pass} passed, ${fail} failed`);
a.close(); b.close();
process.exit(fail ? 1 : 0);
