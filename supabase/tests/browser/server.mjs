// BONFREE local test backend: static site + a PostgREST/GoTrue-compatible
// subset backed by PGlite running the REAL supabase/schema.sql + seed.sql.
// Usage: node server.mjs [port]
import { PGlite } from "@electric-sql/pglite";
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";

const PORT = Number(process.argv[2] || 8790);
const SITE = "/Users/admin/aayan project";
const SQL = SITE + "/supabase/";
const db = new PGlite();
const stub = readFileSync("/tmp/bfh-db/run-tests.mjs", "utf8").match(/const SUPABASE_STUB = `([\s\S]*?)`;/)[1];
await db.exec(stub);
await db.exec(`create table if not exists auth.passwords (email text primary key, password text);`);
await db.exec(readFileSync(SQL + "schema.sql", "utf8"));
await db.exec(readFileSync(SQL + "seed.sql", "utf8"));

// Test accounts
const U = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const USERS = [
  { id: U(1), email: "owner@bonfree.test", password: "Owner#2026", name: "Aayan Owner" },
  { id: U(2), email: "till@bonfree.test", password: "Till#2026", name: "Riya Till" },
  { id: U(3), email: "viewer@bonfree.test", password: "View#2026", name: "Report Viewer" },
];
for (const u of USERS) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [u.id, u.email, JSON.stringify({ full_name: u.name })]);
  await db.query(`insert into auth.passwords values ($1, $2)`, [u.email, u.password]);
}
await db.exec(`select public.promote_to_admin('owner@bonfree.test');
  update public.app_settings set store_name = 'BONFREE', address = '12 Hill Road, Bandra West, Mumbai 400050', contact_phone = '+91 98200 00000',
    contact_email = 'hello@bonfree.test', opening_hours = 'Mon – Sun · 11:00 – 21:00', google_review_url = 'https://g.page/r/bonfree-test/review',
    instagram_url = 'https://www.instagram.com/bonfree.hub', whatsapp_number = '+919820000000', maps_url = 'https://maps.google.com/?q=Bandra' where id = 1;
  update public.profiles set role = 'staff' where email in ('till@bonfree.test', 'viewer@bonfree.test');
  insert into public.staff (profile_id, permissions, job_title, is_active) values
    ('${U(2)}', array['award_stamps','process_redemptions','view_customers'], 'Till', true),
    ('${U(3)}', array['view_reports'], 'Analyst', true);
  update public.loyalty_programmes set cooldown_minutes = 0 where is_active;`);

let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const makeJwt = (u) => b64u({ alg: "HS256", typ: "JWT" }) + "." + b64u({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 }) + ".sig";
function claimsFrom(req) {
  const h = req.headers.authorization || "";
  const tok = h.replace(/^Bearer\s+/i, "");
  const parts = tok.split(".");
  if (parts.length !== 3) return null;
  try { const p = JSON.parse(Buffer.from(parts[1], "base64url").toString()); return p.sub ? p : null; } catch { return null; }
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
const q = (id) => { if (!IDENT.test(id)) throw httpErr(400, "PGRST100", "bad identifier " + id); return '"' + id + '"'; };
function httpErr(status, code, message, hint) { const e = new Error(message); e.status = status; e.code = code; e.hint = hint; return e; }

function splitTop(s) {
  const out = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
function toParam(v) { return v === undefined ? null : v; }

async function relationship(base, target) {
  const r = await db.query(`
    select c.conrelid::regclass::text as src, c.confrelid::regclass::text as dst,
           (select attname from pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as col,
           (select attname from pg_attribute where attrelid = c.confrelid and attnum = c.confkey[1]) as refcol
    from pg_constraint c where c.contype = 'f'
      and ((c.conrelid = $1::regclass and c.confrelid = $2::regclass) or (c.conrelid = $2::regclass and c.confrelid = $1::regclass))`,
    ["public." + base, "public." + target]);
  return r.rows;
}

async function selectList(table, sel, alias) {
  const items = splitTop(sel || "*");
  const out = [];
  for (const it of items) {
    const m = it.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:!inner)?\((.*)\)$/);
    if (m) {
      const name = m[1] || m[2], target = m[2], inner = m[3];
      const rels = await relationship(table, target);
      if (!rels.length) throw httpErr(400, "PGRST200", "no relationship " + table + "->" + target);
      const r = rels[0];
      const sub = await selectList(target, inner, "e_" + target);
      if (r.src.replace("public.", "") === table) {
        out.push(`(select to_jsonb(x) from (select ${sub} from public.${q(target)} e_${target} where e_${target}.${q(r.refcol)} = ${alias}.${q(r.col)}) x) as ${q(name)}`);
      } else {
        out.push(`(select coalesce(jsonb_agg(x), '[]'::jsonb) from (select ${sub} from public.${q(target)} e_${target} where e_${target}.${q(r.col)} = ${alias}.${q(r.refcol)}) x) as ${q(name)}`);
      }
    } else if (it === "*") out.push(alias + ".*");
    else {
      const mm = it.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)$/);
      if (!mm) throw httpErr(400, "PGRST100", "bad select " + it);
      out.push(`${alias}.${q(mm[2])}` + (mm[1] ? " as " + q(mm[1]) : ""));
    }
  }
  return out.join(", ");
}

function cond(col, expr, params, alias) {
  let neg = false;
  if (expr.startsWith("not.")) { neg = true; expr = expr.slice(4); }
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot), val = expr.slice(dot + 1);
  const c = alias + "." + q(col);
  const P = (v) => { params.push(v === "true" ? true : v === "false" ? false : v); return "$" + params.length; };
  let sql;
  switch (op) {
    case "eq": sql = `${c} = ${P(val)}`; break;
    case "neq": sql = `${c} <> ${P(val)}`; break;
    case "gt": sql = `${c} > ${P(val)}`; break;
    case "gte": sql = `${c} >= ${P(val)}`; break;
    case "lt": sql = `${c} < ${P(val)}`; break;
    case "lte": sql = `${c} <= ${P(val)}`; break;
    case "like": sql = `${c}::text like ${P(val.replace(/\*/g, "%"))}`; break;
    case "ilike": sql = `${c}::text ilike ${P(val.replace(/\*/g, "%"))}`; break;
    case "is": sql = `${c} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`; break;
    case "in": {
      const items = val.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      sql = `${c}::text = any(${P("{" + items.map((x) => '"' + x + '"').join(",") + "}")}::text[])`; break;
    }
    case "cs": sql = `${c} @> ${P(val)}`; break;
    case "ov": sql = `${c} && ${P(val)}`; break;
    default: throw httpErr(400, "PGRST100", "unsupported op " + op);
  }
  return neg ? `not (${sql})` : sql;
}
function whereFrom(sp, params, alias) {
  const parts = [];
  for (const [k, v] of sp) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (k === "or" || k === "and") {
      const inner = splitTop(v.replace(/^\(|\)$/g, "")).map((x) => {
        const i = x.indexOf("."); return cond(x.slice(0, i), x.slice(i + 1), params, alias);
      });
      parts.push("(" + inner.join(k === "or" ? " or " : " and ") + ")");
    } else parts.push(cond(k, v, params, alias));
  }
  return parts.length ? " where " + parts.join(" and ") : "";
}
function orderFrom(o, alias) {
  if (!o) return "";
  return " order by " + o.split(",").map((p) => {
    const [col, ...mods] = p.split(".");
    return alias + "." + q(col) + (mods.includes("desc") ? " desc" : " asc") + (mods.includes("nullslast") ? " nulls last" : mods.includes("nullsfirst") ? " nulls first" : "");
  }).join(", ");
}

async function withRole(req, fn) {
  const claims = claimsFrom(req);
  const role = claims ? "authenticated" : "anon";
  const ip = req.headers["x-test-ip"] || "203.0.113.7";
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`,
      [claims ? JSON.stringify(claims) : "", JSON.stringify({ "x-forwarded-for": ip })]);
    await db.exec(`set local role ${role}`);
    const out = await fn(role);
    await db.exec("commit");
    return out;
  } catch (e) {
    await db.exec("rollback").catch(() => {});
    throw e;
  }
}

function pgToHttp(e, role) {
  if (e.status) return e;
  const code = e.code || "XX000";
  const status = code === "42501" ? (role === "anon" ? 401 : 403) : code === "P0001" ? 400 : code === "23505" ? 409 : code.startsWith("22") || code.startsWith("23") ? 400 : 400;
  return Object.assign(new Error(e.message), { status, code, hint: e.hint || null, details: e.detail || null });
}

async function rest(req, res, url, body) {
  const path = url.pathname.replace(/^\/rest\/v1\//, "");
  const sp = url.searchParams;
  const prefer = req.headers.prefer || "";
  const wantObj = (req.headers.accept || "").includes("vnd.pgrst.object");
  let role = claimsFrom(req) ? "authenticated" : "anon";
  try {
    const result = await serial(() => withRole(req, async () => {
      if (path.startsWith("rpc/")) {
        const fn = path.slice(4);
        const args = body ? JSON.parse(body) : Object.fromEntries(sp);
        const keys = Object.keys(args);
        const params = keys.map((k) => toParam(args[k]));
        const sql = `select to_jsonb(public.${q(fn)}(${keys.map((k, i) => q(k) + " => $" + (i + 1)).join(", ")})) as r`;
        const r = await db.query(sql, params);
        return { json: r.rows[0].r };
      }
      const table = path;
      q(table);
      const params = [];
      if (req.method === "GET" || req.method === "HEAD") {
        const cols = await selectList(table, sp.get("select"), "t0");
        const where = whereFrom(sp, params, "t0");
        let sql = `select ${cols} from public.${q(table)} t0${where}${orderFrom(sp.get("order"), "t0")}`;
        if (sp.get("limit")) sql += " limit " + Number(sp.get("limit"));
        if (sp.get("offset")) sql += " offset " + Number(sp.get("offset"));
        const rows = (await db.query(`select coalesce(jsonb_agg(x), '[]'::jsonb) as r from (${sql}) x`, params)).rows[0].r;
        let count = null;
        if (/count=exact/.test(prefer)) count = (await db.query(`select count(*)::int n from public.${q(table)} t0${where}`, params)).rows[0].n;
        return { json: rows, count, offset: Number(sp.get("offset") || 0) };
      }
      const ret = /return=representation/.test(prefer);
      if (req.method === "POST") {
        let rows = JSON.parse(body || "[]"); if (!Array.isArray(rows)) rows = [rows];
        const out = [];
        for (const row of rows) {
          const keys = Object.keys(row); const ps = keys.map((k) => toParam(row[k]));
          let sql = `insert into public.${q(table)} (${keys.map(q).join(", ")}) values (${keys.map((_, i) => "$" + (i + 1)).join(", ")})`;
          if (/resolution=merge-duplicates/.test(prefer)) {
            const oc = (sp.get("on_conflict") || "id").split(",").map(q).join(", ");
            sql += ` on conflict (${oc}) do update set ${keys.map((k) => q(k) + " = excluded." + q(k)).join(", ")}`;
          }
          const r = await db.query(sql + " returning to_jsonb(" + q(table) + ".*) as r", ps);
          out.push(r.rows[0].r);
        }
        return { json: ret ? out : null, status: ret ? 201 : 201 };
      }
      if (req.method === "PATCH") {
        const row = JSON.parse(body || "{}"); const keys = Object.keys(row);
        keys.forEach((k) => params.push(toParam(row[k])));
        const set = keys.map((k, i) => q(k) + " = $" + (i + 1)).join(", ");
        const where = whereFrom(sp, params, "t0");
        const r = await db.query(`update public.${q(table)} t0 set ${set}${where} returning to_jsonb(t0.*) as r`, params);
        return { json: ret ? r.rows.map((x) => x.r) : null, status: ret ? 200 : 204 };
      }
      if (req.method === "DELETE") {
        const where = whereFrom(sp, params, "t0");
        const r = await db.query(`delete from public.${q(table)} t0${where} returning to_jsonb(t0.*) as r`, params);
        return { json: ret ? r.rows.map((x) => x.r) : null, status: ret ? 200 : 204 };
      }
      throw httpErr(405, "PGRST", "method");
    }));
    const headers = { "content-type": "application/json" };
    if (result.count != null) {
      const n = Array.isArray(result.json) ? result.json.length : 0;
      headers["content-range"] = (n ? result.offset + "-" + (result.offset + n - 1) : "*") + "/" + result.count;
    }
    let payload = result.json;
    if (wantObj && Array.isArray(payload)) {
      if (payload.length !== 1) { res.writeHead(406, headers); return res.end(JSON.stringify({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: "Results contain " + payload.length + " rows", hint: null })); }
      payload = payload[0];
    }
    res.writeHead(result.status || 200, headers);
    if (req.method === "HEAD" || payload === null && result.status === 204) return res.end();
    res.end(payload === null ? "" : JSON.stringify(payload));
  } catch (e0) {
    const e = pgToHttp(e0, role);
    res.writeHead(e.status || 400, { "content-type": "application/json" });
    res.end(JSON.stringify({ code: e.code, message: e.message, details: e.details || null, hint: e.hint || null }));
  }
}

async function auth(req, res, url, body) {
  const json = (s, o) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  const p = url.pathname.replace("/auth/v1/", "");
  if (p === "token" && url.searchParams.get("grant_type") === "password") {
    const { email, password } = JSON.parse(body || "{}");
    const r = await serial(() => db.query(`select u.id, u.email from auth.users u join auth.passwords p on p.email = u.email where u.email = $1 and p.password = $2`, [String(email).toLowerCase(), password]));
    if (!r.rows.length) return json(400, { error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials", code: "invalid_credentials" });
    const u = r.rows[0];
    const user = { id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    return json(200, { access_token: makeJwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + u.id, user });
  }
  if (p === "token" && url.searchParams.get("grant_type") === "refresh_token") {
    const { refresh_token } = JSON.parse(body || "{}");
    const id = String(refresh_token || "").replace(/^r-/, "");
    const r = await serial(() => db.query(`select id, email from auth.users where id::text = $1`, [id]));
    if (!r.rows.length) return json(400, { error: "invalid_grant", msg: "Invalid Refresh Token" });
    const u = r.rows[0];
    return json(200, { access_token: makeJwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + u.id, user: { id: u.id, email: u.email, aud: "authenticated", role: "authenticated" } });
  }
  if (p === "user") {
    const c = claimsFrom(req);
    if (!c) return json(401, { msg: "invalid JWT", code: "bad_jwt" });
    return json(200, { id: c.sub, email: c.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} });
  }
  if (p === "logout") { res.writeHead(204); return res.end(); }
  if (p === "recover") return json(200, {});
  return json(404, { msg: "not mocked: " + p });
}

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:" + PORT);
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "*");
  res.setHeader("access-control-allow-methods", "GET,POST,PATCH,DELETE,HEAD,OPTIONS");
  res.setHeader("access-control-expose-headers", "content-range");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  let body = "";
  for await (const chunk of req) body += chunk;
  if (url.pathname.startsWith("/rest/v1/")) return rest(req, res, url, body);
  if (url.pathname.startsWith("/auth/v1/")) return auth(req, res, url, body);
  if (url.pathname === "/__sql" && req.method === "POST") { // test hook (local only)
    try { const r = await serial(() => db.exec(body)); res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(r.map((x) => x.rows))); }
    catch (e) { await serial(() => db.exec("rollback").catch(() => {})); res.writeHead(400); return res.end(JSON.stringify({ error: e.message })); }
  }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith("/")) p += "index.html";
  if (p === "/js/config.js") {
    const src = readFileSync(SITE + "/js/config.js", "utf8").replace(/SUPABASE_URL:\s*"[^"]*"/, `SUPABASE_URL: "http://127.0.0.1:${PORT}"`);
    res.writeHead(200, { "content-type": "text/javascript" }); return res.end(src);
  }
  const file = normalize(join(SITE, p));
  if (!file.startsWith(SITE) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/html" }); return res.end(existsSync(SITE + "/404.html") ? readFileSync(SITE + "/404.html") : "not found");
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
}).listen(PORT, "127.0.0.1", () => console.log("BONFREE test backend on http://127.0.0.1:" + PORT));
