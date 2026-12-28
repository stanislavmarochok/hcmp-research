// Local, disposable PostgreSQL. From the repository root:
// npm install --prefix .hcmp-private/verification-tools --no-audit --no-fund @electric-sql/pglite@0.6.4
// node tools/test-verification.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = createRequire(
  new URL("../.hcmp-private/verification-tools/package.json", import.meta.url)
)("@electric-sql/pglite");

const db = await PGlite.create();
await db.exec(
  "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;"
);
for (const file of fs
  .readdirSync("supabase/migrations")
  .filter((x) =>
    /document_workspace|symbol_contributions|contribution_moderation|library_verification/.test(x)
  )) {
  await db.exec(fs.readFileSync("supabase/migrations/" + file, "utf8"));
}
const admin = "bd8cbb04-f247-4c3b-befd-315075d079f2",
  user = "12345678-2222-4321-8123-012345678901",
  id = "22345678-2222-4321-8123-012345678901",
  key = "key:" + id,
  symbol = "symbol:example:" + "a".repeat(64),
  message = "message:example:" + "c".repeat(64);
const login = async (who) =>
  db.exec("reset role;set app.uid='" + (who || "") + "';set role " + (who ? "authenticated" : "anon"));
const one = async (s, params = []) => (await db.query(s, params)).rows[0].r;
const status = () => one("select hcmp_verification_status($1::text[]) r", [[key, symbol, message]]);
const toggle = (item, step, value, expected = null) =>
  one("select hcmp_set_verification($1,$2,$3,$4) r", [item, step, value, expected]);
await db.exec(
  "insert into auth.users(id) values ('" +
    admin +
    "'),('" +
    user +
    "');insert into public.hcmp_documents(id,owner_id,kind,title,image) values ('" +
    id +
    "','" +
    user +
    "','key','My scan','data:image/png;base64,QQ==')"
);
const stamp = await one("select updated_at::text r from public.hcmp_documents");
await db.exec(
  "insert into public.hcmp_symbols(id,owner_id,title,samples,preview) values ('" +
    id +
    "','" +
    user +
    "','Sample','[\"data:image/png;base64,QQ==\"]','data:image/jpeg;base64,QQ==')"
);
await login(null);
assert.equal((await status()).canVerify, false);
await assert.rejects(toggle(symbol, "samples", true), /permission denied/);
await login(user);
await assert.rejects(toggle(symbol, "samples", true), /unavailable/);
await assert.rejects(db.exec("insert into hcmp_verifiers values ('" + user + "')"), /permission denied/);
await login(admin);
assert((await status()).canVerify);
await assert.rejects(toggle(key, "elements", true, stamp), /unavailable/);
await assert.rejects(toggle(message, "pairs", true), /Invalid/);
await assert.rejects(toggle(symbol, "elements", true), /Invalid/);
assert.deepEqual((await toggle(symbol, "samples", true)).items[symbol], ["samples"]);
assert.deepEqual((await toggle(symbol, "geometry", true)).items[symbol], ["geometry", "samples"]);
await db.exec("reset role;insert into hcmp_verifiers values ('" + user + "')");
await login(user);
assert.deepEqual((await toggle(symbol, "samples", false)).items[symbol], ["geometry"]);
assert.deepEqual((await toggle("symbol:" + id, "samples", true)).items["symbol:" + id], ["samples"]);
await assert.rejects(toggle(key, "sections", true), /changed/);
assert.deepEqual((await toggle(key, "sections", true, stamp)).items[key], ["sections"]);
await login(null);
assert(!(await status()).items[key]);
assert.deepEqual((await one("select hcmp_verification_status($1::text[]) r", [["symbol:" + id]])).items, {});
assert.deepEqual((await status()).items[symbol], ["geometry"]);
await login(user);
await db.exec("update hcmp_documents set title='Metadata only'");
assert.deepEqual((await status()).items[key], ["sections"]);
await db.exec("update hcmp_documents set image='data:image/png;base64,Qg=='");
assert(!(await status()).items[key]);
await db.exec("reset role;delete from hcmp_verifiers");
await login(user);
assert.equal((await status()).canVerify, false);
await db.close();
console.log("Verification permissions, stages, private visibility, content resets and revocation passed");
