// Runs BONFREE-HUB's schema.sql + seed.sql + security_tests.sql in an embedded
// PostgreSQL (PGlite), with a minimal stand-in for Supabase's auth schema/roles.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const ROOT = "/Users/admin/aayan project/supabase/";
const db = new PGlite();
const notices = [];

// --- Minimal Supabase environment -------------------------------------------
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
grant anon, authenticated, service_role to current_user;
create schema auth;
create table auth.users (
  id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb,
  aud text, role text, created_at timestamptz default now()
);
-- Same definition Supabase uses.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
         (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Supabase's default privileges (the schema must cope with these)
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
`;

async function run(label, sql) {
  try {
    await db.exec(sql, { onNotice: (n) => notices.push(n.message) });
    console.log(`OK    ${label}`);
    return true;
  } catch (e) {
    console.log(`ERROR ${label}: ${e.message}${e.hint ? "  (hint: " + e.hint + ")" : ""}${e.where ? "\n      where: " + e.where : ""}`);
    return false;
  }
}

const ok =
  (await run("Supabase stub", SUPABASE_STUB)) &&
  (await run("schema.sql", readFileSync(ROOT + "schema.sql", "utf8"))) &&
  (await run("schema.sql (re-run, must be idempotent)", readFileSync(ROOT + "schema.sql", "utf8"))) &&
  (await run("seed.sql", readFileSync(ROOT + "seed.sql", "utf8")));

let testsOk = false;
if (ok) {
  notices.length = 0;
  testsOk = await run("tests/security_tests.sql", readFileSync(ROOT + "tests/security_tests.sql", "utf8"));
  if (!testsOk) await db.exec("rollback").catch(() => {});
  notices.filter((n) => /PASS|FAIL|ALL TESTS/.test(n)).forEach((n) => console.log("      " + n));
  const passes = notices.filter((n) => n.startsWith("PASS")).length;
  console.log(`\n${passes} PASS notices · ${testsOk ? "suite completed" : "suite FAILED"}`);
}
process.exit(ok && testsOk ? 0 : 1);
