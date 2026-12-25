import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const filename = fileURLToPath(new URL("../src/lib/outlet-capability-policy.ts", import.meta.url));
const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
mod.require = name => name === "server-only" ? {} : require(name);
mod._compile(source, filename);
const { outletCapabilityPredicate } = mod.exports;
const dialect = new PgDialect();
const actor = { kind: "verified", userId: "00000000-0000-4000-8000-000000000001" };
const target = { userId: sql.raw("grant_row.user_id"), currentRole: sql.raw("grant_row.role") };
const render = (request, who = actor) => dialect.sqlToQuery(outletCapabilityPredicate(who, request));

test("queue and intake have different role capabilities and require active approved business", () => {
  assert.match(render({ action: "QUEUE" }).sql, /'MANAGER', 'LEADER', 'STAFF'/);
  assert.match(render({ action: "INTAKE" }).sql, /'MANAGER', 'LEADER'/);
  assert.doesNotMatch(render({ action: "INTAKE" }).sql, /'STAFF'/);
  for (const action of ["QUEUE", "INTAKE", "AUDIT", "STAFF_MANAGE"]) {
    const query = render({ action });
    assert.match(query.sql, /l\.business_id = b\.id/);
    assert.match(query.sql, /b\.status = 'ACTIVE'/);
    assert.match(query.sql, /policy_user\.email_verified = true/);
    assert.match(query.sql, /oa\.revoked_at is null/);
    assert.match(query.sql, /policy_v\.status = 'APPROVED'/);
  }
});

test("manager and leader may invite only subordinate roles, while owners may set up before approval", () => {
  const staff = render({ action: "INVITE", role: "STAFF" }).sql;
  assert.match(staff, /'MANAGER', 'LEADER'/);
  assert.match(staff, /b\.owner_id = \$\d+::uuid and \(true\)/);
  assert.match(render({ action: "INVITE", role: "LEADER" }).sql, /oa\.role::text = 'MANAGER'/);
  assert.match(render({ action: "INVITE", role: "MANAGER" }).sql, /oa\.revoked_at is null and \(false\)/);
  for (const request of [{ action: "GRANT_CREATE", role: "STAFF", userId: target.userId }, { action: "GRANT_CHANGE", role: "STAFF", target }, { action: "GRANT_REVOKE", target }]) {
    assert.match(render(request).sql, /grant_row\.user_id <> \$\d+/);
  }
  assert.match(render({ action: "GRANT_REVOKE", target }).sql, /'LEADER', 'STAFF'/);
});

test("unknown actions, malformed targets and unverified actors fail closed", () => {
  for (const request of [{ action: "UNKNOWN" }, { action: "INVITE", role: "VIEWER" }, { action: "GRANT_CREATE", role: "OWNER", userId: target.userId }, { action: "GRANT_CREATE", role: "STAFF", userId: "claim" }, { action: "GRANT_CHANGE", role: "STAFF" }, { action: "GRANT_REVOKE", target: { userId: target.userId } }]) assert.equal(render(request).sql, "false");
  for (const who of [{ kind: "unverified" }, { kind: "unauthenticated" }, { kind: "verified", userId: "" }]) assert.equal(render({ action: "QUEUE" }, who).sql, "false");
});
