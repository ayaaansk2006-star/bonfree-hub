import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const R = "/Users/admin/aayan project/supabase/";
const stub = readFileSync("/tmp/bfh-db/run-tests.mjs","utf8").match(/const SUPABASE_STUB = `([\s\S]*?)`;/)[1];
let failures = 0;
async function suite(db, file) {
  const notes = [];
  try { await db.exec(readFileSync(R + file, "utf8"), { onNotice: n => notes.push(n.message) }); }
  catch (e) { failures++; console.log("  ERROR", file, e.message, e.where || ""); await db.exec("rollback").catch(()=>{}); }
  notes.filter(n => /PASS|FAIL|ALL/.test(n)).forEach(n => console.log("   ", n));
}
// A) Fresh install
{
  console.log("== Fresh install");
  const db = new PGlite();
  await db.exec(stub); await db.exec(readFileSync(R+"schema.sql","utf8")); await db.exec(readFileSync(R+"seed.sql","utf8"));
  await suite(db, "tests/loyalty_v2_tests.sql");
  await suite(db, "tests/security_tests.sql");
}
// B) Upgrade an existing v1 database with real-looking legacy data
{
  console.log("== Upgrade v1 → v2 with existing data");
  const db = new PGlite();
  await db.exec(stub); await db.exec(readFileSync("/tmp/bfh-db/schema_v1.sql","utf8")); await db.exec(readFileSync("/tmp/bfh-db/seed_v1.sql","utf8"));
  const U = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
  await db.exec(`insert into auth.users (id,email,raw_user_meta_data) values
    ('${U(1)}','owner@x.io','{"full_name":"Owner"}'),
    ('${U(2)}','legacy1@x.io','{"full_name":"Legacy One","phone":"9876500001"}'),
    ('${U(3)}','legacy2@x.io','{"full_name":"Legacy Two","phone":"+44 7000 000003"}'),
    ('${U(4)}','legacy3@x.io','{"full_name":"Legacy Three"}');
    select public.promote_to_admin('owner@x.io');
    update loyalty_programmes set min_purchase_amount = 0, cooldown_minutes = 0;
    begin; select set_config('request.jwt.claims','{"sub":"${U(1)}"}',true); set local role authenticated;
    select public.award_stamps('${U(2)}','OLD-1',1500,null); select public.award_stamps('${U(2)}','OLD-2',1500,null);
    commit;`);
  const before = (await db.query(`select (select count(*) from profiles)::int p, (select count(*) from stamp_transactions)::int t, (select count(*) from purchases)::int pu, (select stamps_collected from loyalty_cards where customer_id='${U(2)}') s`)).rows[0];
  await db.exec(readFileSync(R+"schema.sql","utf8")); // the upgrade
  await db.exec(readFileSync(R+"schema.sql","utf8")); // and re-run
  await db.exec(readFileSync(R+"seed.sql","utf8"));
  const after = (await db.query(`select (select count(*) from profiles)::int p, (select count(*) from stamp_transactions)::int t, (select count(*) from purchases)::int pu, (select stamps_collected from loyalty_cards where customer_id='${U(2)}') s`)).rows[0];
  const ok1 = JSON.stringify(before) === JSON.stringify(after);
  console.log(ok1 ? "    PASS: all profiles, purchases, stamps and cards preserved" : "    FAIL: data changed " + JSON.stringify([before, after])); if(!ok1) failures++;
  const ph = (await db.query(`select email, phone, qr_token is not null q, signup_source from profiles order by email`)).rows;
  const ok2 = ph.find(r=>r.email==='legacy1@x.io').phone === '+919876500001' && ph.find(r=>r.email==='legacy2@x.io').phone === '+447000000003' && ph.every(r=>r.q && r.signup_source==='legacy');
  console.log(ok2 ? "    PASS: legacy phones canonicalised (+91 / international kept), QR tokens back-filled" : "    FAIL: " + JSON.stringify(ph)); if(!ok2) failures++;
  await db.exec("set role anon");
  const r = (await db.query(`select public.card_open('98765 00001', null, null, 'qr') r`)).rows[0].r;
  const ok3 = r.status === 'verify_required';
  console.log(ok3 ? "    PASS: legacy member entering their number must verify the device in store (no takeover)" : "    FAIL: " + JSON.stringify(r)); if(!ok3) failures++;
  await db.exec("reset role");
  const v = (await db.query(`select count(*)::int n from admin_customers`)).rows[0].n;
  console.log(v === 3 ? "    PASS: admin_customers view upgraded" : "    FAIL: view " + v); if (v!==3) failures++;
  await suite(db, "tests/loyalty_v2_tests.sql");
  await suite(db, "tests/security_tests.sql");
}
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL GOOD");
process.exit(failures ? 1 : 0);
