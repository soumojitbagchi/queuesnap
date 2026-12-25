import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const host = process.env.QUEUESNAP_TEST_PGHOST;
const filename = fileURLToPath(new URL("../src/lib/outlet-capability-policy.ts", import.meta.url));
const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
mod.require = name => name === "server-only" ? {} : require(name);
mod._compile(source, filename);
const { outletCapabilityPredicate } = mod.exports;
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
function render(query) {
  const { sql: text, params } = new PgDialect().sqlToQuery(query);
  return text.replace(/\$(\d+)/g, (_, index) => literal(params[Number(index) - 1]));
}

test("role hierarchy and pending owner setup are enforced by PostgreSQL", { skip: !host }, () => {
  const owner = randomUUID(), manager = randomUUID(), leader = randomUUID(), staff = randomUUID(), viewer = randomUUID(), stranger = randomUUID(), business = randomUUID(), outlet = randomUUID();
  const users = [owner, manager, leader, staff, viewer, stranger];
  const userRows = users.map((id, index) => `('${id}','User ${index}','${id}@example.invalid',true)`).join(",");
  const checks = [];
  function check(label, userId, request, expected) {
    const predicate = render(outletCapabilityPredicate({ kind: "verified", userId }, request));
    checks.push({ label, expected });
    return `SELECT '${label}=' || (${predicate})::text FROM business_locations l JOIN businesses b ON b.id=l.business_id WHERE l.id='${outlet}';`;
  }
  const pending = [check("pending_owner_setup", owner, { action: "STAFF_MANAGE" }, true), check("pending_owner_queue", owner, { action: "QUEUE" }, false), check("pending_manager_setup", manager, { action: "STAFF_MANAGE" }, false)].join("\n");
  const target = { userId: sql.raw(`'${leader}'::uuid`), currentRole: sql.raw("'LEADER'::text") };
  const approved = [
    check("owner_invites_manager", owner, { action: "INVITE", role: "MANAGER" }, true),
    check("manager_invites_leader", manager, { action: "INVITE", role: "LEADER" }, true),
    check("manager_invites_manager", manager, { action: "INVITE", role: "MANAGER" }, false),
    check("leader_invites_staff", leader, { action: "INVITE", role: "STAFF" }, true),
    check("leader_invites_leader", leader, { action: "INVITE", role: "LEADER" }, false),
    check("manager_manages_leader", manager, { action: "STAFF_TARGET", userId: sql.raw(`'${leader}'::uuid`) }, true),
    check("leader_manages_manager", leader, { action: "STAFF_TARGET", userId: sql.raw(`'${manager}'::uuid`) }, false),
    check("leader_manages_unlinked", leader, { action: "STAFF_TARGET", userId: sql.raw("NULL::uuid") }, true),
    check("manager_manages_owner", manager, { action: "STAFF_TARGET", userId: sql.raw(`'${owner}'::uuid`) }, false),
    check("manager_manages_self", manager, { action: "STAFF_TARGET", userId: sql.raw(`'${manager}'::uuid`) }, false),
    check("manager_revokes_leader", manager, { action: "GRANT_REVOKE", target }, true),
    check("leader_revokes_self", leader, { action: "GRANT_REVOKE", target }, false),
    check("leader_intake", leader, { action: "INTAKE" }, true),
    check("staff_queue", staff, { action: "QUEUE" }, true),
    check("staff_intake", staff, { action: "INTAKE" }, false),
    check("viewer_queue", viewer, { action: "QUEUE" }, false),
    check("stranger_queue", stranger, { action: "QUEUE" }, false),
  ].join("\n");
  const script = `BEGIN;
    INSERT INTO users (id,name,email,email_verified) VALUES ${userRows};
    INSERT INTO businesses (id,owner_id,name) VALUES ('${business}','${owner}','Test');
    INSERT INTO business_locations (id,business_id,name,slug,address,city,state,postal_code,country_code,latitude,longitude,timezone,phone) VALUES ('${outlet}','${business}','Test','${outlet}','Road','City','State','123','IN',0,0,'Asia/Kolkata','1234567');
    INSERT INTO verifications (type,business_id,status,submitted_by) VALUES ('BUSINESS','${business}','PENDING','${owner}');
    INSERT INTO outlet_access (user_id,location_id,role,granted_by) VALUES ('${manager}','${outlet}','MANAGER','${owner}'), ('${leader}','${outlet}','LEADER','${owner}'), ('${staff}','${outlet}','STAFF','${owner}'), ('${viewer}','${outlet}','VIEWER','${owner}');
    ${pending}
    UPDATE verifications SET status='APPROVED' WHERE business_id='${business}';
    ${approved}
    ROLLBACK;`;
  const output = execFileSync("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", script], { env: { ...process.env, PGHOST: host, PGPORT: process.env.QUEUESNAP_TEST_PGPORT ?? "5432", PGDATABASE: process.env.QUEUESNAP_TEST_PGDATABASE ?? "postgres" }, encoding: "utf8" });
  for (const { label, expected } of checks) assert.match(output, new RegExp(`(?:^|\\n)${label}=${expected}(?:\\n|$)`), label);
});
