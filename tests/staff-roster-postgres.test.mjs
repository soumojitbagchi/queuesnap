import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { readSmallJson } from "../src/lib/outlet-request.ts";

const host = process.env.QUEUESNAP_TEST_PGHOST;
function load(path, overrides) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = name => Object.hasOwn(overrides, name) ? overrides[name] : require(name);
  mod._compile(source, filename); return mod.exports;
}
const literal = value => value === null ? "NULL" : typeof value === "boolean" ? String(value) : `'${String(value).replaceAll("'", "''")}'`;
function render(query) {
  const { sql, params } = new PgDialect().sqlToQuery(query);
  return sql.replace(/\$(\d+)/g, (_, index) => literal(params[Number(index) - 1]));
}

test("staff creation and its audit commit once with a verified session", { skip: !host }, async () => {
  const user = randomUUID(), sessionId = randomUUID(), business = randomUUID(), outlet = randomUUID(), staff = randomUUID(), rejectedStaff = randomUUID(), guestId = randomUUID();
  const actor = { kind: "verified", userId: user, sessionId };
  let mutation, batch;
  const route = load("../src/app/api/businesses/[id]/outlets/[outletId]/staff/route.ts", {
    "@/db": { db: {} },
    "@/lib/businesses-server": { getVerifiedBusinessUser: async () => actor },
    "@/lib/business-mutation-lock": { executeVerifiedBusinessMutation: async (_id, _actor, query) => { mutation = query; return { rows: [{ id: staff, created: true }] }; } },
    "@/lib/outlet-capability-policy": { outletCapabilityPredicate: () => null },
    "@/lib/outlet-request": { readSmallJson },
    "@/lib/queue-server": { queueUuid: /^[0-9a-f-]{36}$/i, queueHeaders: {}, queueError: status => new Response(null, { status }), trustedQueueRequest: () => true },
  });
  const response = await route.POST(new Request("http://localhost/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Test worker", requestId: staff }) }), { params: Promise.resolve({ id: business, outletId: outlet }) });
  assert.equal(response.status, 201);
  const helper = load("../src/lib/business-mutation-lock.ts", {
    "server-only": {}, "@/db": { db: { execute: query => query, batch: async queries => { batch = queries; return [{}, {}, {}, { rows: [] }]; } } },
  });
  await helper.executeVerifiedBusinessMutation(business, actor, mutation);
  const [isolation, lock, guard, write] = batch.map(render);
  const renameResponse = await route.PATCH(new Request("http://localhost/", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Renamed worker", staffId: staff }) }), { params: Promise.resolve({ id: business, outletId: outlet }) });
  assert.equal(renameResponse.status, 200);
  const rename = render(mutation);
  await route.POST(new Request("http://localhost/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Another worker", requestId: rejectedStaff }) }), { params: Promise.resolve({ id: business, outletId: outlet }) });
  const rejectedWrite = render(mutation);
  await helper.executeOutletMutation(outlet, { userId: user, sessionId, guestId }, sql`SELECT 1`);
  const queueGuard = render(batch[2]);
  await helper.executeOutletMutation(outlet, { userId: null, sessionId: null, guestId: null }, sql`SELECT 1`);
  const emptyQueueGuard = render(batch[2]);
  const script = `BEGIN; ${isolation};
    INSERT INTO users (id,name,email,email_verified) VALUES ('${user}','Owner','${user}@example.invalid',true);
    INSERT INTO auth_sessions (id,user_id,token,expires_at) VALUES ('${sessionId}','${user}','${sessionId}',clock_timestamp() + interval '1 hour');
    INSERT INTO guest_queue_sessions (id,token_hash,expires_at) VALUES ('${guestId}','${guestId}',clock_timestamp() + interval '1 hour');
    INSERT INTO businesses (id,owner_id,name) VALUES ('${business}','${user}','Test');
    INSERT INTO business_locations (id,business_id,name,slug,address,city,state,postal_code,country_code,latitude,longitude,timezone,phone) VALUES ('${outlet}','${business}','Test','${outlet}','Road','City','State','123','IN',0,0,'Asia/Kolkata','1234567');
    INSERT INTO verifications (type,business_id,status,submitted_by) VALUES ('BUSINESS','${business}','PENDING','${user}');
    INSERT INTO verifications (type,location_id,status,submitted_by) VALUES ('OUTLET','${outlet}','PENDING','${user}');
    ${lock}; ${guard}; ${queueGuard}; ${write}; ${write}; ${rename}; ${rename};
    ALTER TABLE staff_audit_events ADD CONSTRAINT queuesnap_test_audit_failure CHECK (action <> 'STAFF_CREATED') NOT VALID;
    DO $test$ BEGIN BEGIN EXECUTE $stmt$${rejectedWrite}$stmt$; RAISE EXCEPTION 'audit failure was not enforced'; EXCEPTION WHEN check_violation THEN NULL; END; END $test$;
    SELECT 'rolled_back=' || (SELECT count(*) FROM staff WHERE id='${rejectedStaff}');
    DELETE FROM auth_sessions WHERE id='${sessionId}';
    DO $test$ BEGIN BEGIN PERFORM checked.verification FROM (${guard}) AS checked(verification); RAISE EXCEPTION 'revoked session was accepted'; EXCEPTION WHEN division_by_zero THEN NULL; END; END $test$;
    DO $test$ BEGIN BEGIN PERFORM checked.verification FROM (${queueGuard}) AS checked(verification); RAISE EXCEPTION 'revoked user session was accepted with guest session'; EXCEPTION WHEN division_by_zero THEN NULL; END; END $test$;
    DO $test$ BEGIN BEGIN PERFORM checked.verification FROM (${emptyQueueGuard}) AS checked(verification); RAISE EXCEPTION 'missing session was accepted'; EXCEPTION WHEN division_by_zero THEN NULL; END; END $test$;
    SELECT (SELECT count(*) FROM staff WHERE id='${staff}') || ',' || (SELECT count(*) FROM staff_locations WHERE staff_id='${staff}') || ',' || (SELECT count(*) FROM staff_audit_events WHERE target_id='${staff}' AND action='STAFF_CREATED');
    SELECT 'renamed=' || (SELECT name FROM staff WHERE id='${staff}') || ',' || (SELECT count(*) FROM staff_audit_events WHERE target_id='${staff}' AND action='STAFF_RENAMED'); ROLLBACK;`;
  const output = execFileSync("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", script], { env: { ...process.env, PGHOST: host, PGPORT: process.env.QUEUESNAP_TEST_PGPORT ?? "5432", PGDATABASE: process.env.QUEUESNAP_TEST_PGDATABASE ?? "postgres" }, encoding: "utf8" });
  assert.match(output, /1,1,1/);
  assert.match(output, new RegExp(`${staff}\\|t`));
  assert.match(output, new RegExp(`${staff}\\|f`));
  assert.match(output, /rolled_back=0/);
  assert.match(output, /renamed=Renamed worker,1/);
});

test("staff creation rechecks review state after waiting for the business lock", { skip: !host }, async () => {
  const user = randomUUID(), sessionId = randomUUID(), business = randomUUID(), outlet = randomUUID(), staff = randomUUID();
  const actor = { kind: "verified", userId: user, sessionId }, appName = `qs_staff_${staff.replaceAll("-", "")}`;
  const env = { ...process.env, PGHOST: host, PGPORT: process.env.QUEUESNAP_TEST_PGPORT ?? "5432", PGDATABASE: process.env.QUEUESNAP_TEST_PGDATABASE ?? "postgres" };
  const args = ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"];
  const query = text => execFileSync("psql", [...args, "-c", text], { env, encoding: "utf8" }).trim();
  const client = name => {
    const process = spawn("psql", args, { env: { ...env, PGAPPNAME: name }, stdio: ["pipe", "pipe", "pipe"] });
    let output = ""; process.stdout.on("data", data => { output += data.toString(); });
    return { process, write: text => process.stdin.write(text), get output() { return output; } };
  };
  async function until(check, label) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 25)); }
    throw new Error(`Timed out waiting for ${label}`);
  }
  let mutation, batch, reviewer, writer;
  try {
    const route = load("../src/app/api/businesses/[id]/outlets/[outletId]/staff/route.ts", {
      "@/db": { db: {} }, "@/lib/businesses-server": { getVerifiedBusinessUser: async () => actor },
      "@/lib/business-mutation-lock": { executeVerifiedBusinessMutation: async (_id, _actor, query) => { mutation = query; return { rows: [{ id: staff, created: true }] }; } },
      "@/lib/outlet-capability-policy": { outletCapabilityPredicate: () => null }, "@/lib/outlet-request": { readSmallJson },
      "@/lib/queue-server": { queueUuid: /^[0-9a-f-]{36}$/i, queueHeaders: {}, queueError: status => new Response(null, { status }), trustedQueueRequest: () => true },
    });
    await route.POST(new Request("http://localhost/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Worker", requestId: staff }) }), { params: Promise.resolve({ id: business, outletId: outlet }) });
    const helper = load("../src/lib/business-mutation-lock.ts", { "server-only": {}, "@/db": { db: { execute: query => query, batch: async queries => { batch = queries; return [{}, {}, {}, { rows: [] }]; } } } });
    await helper.executeVerifiedBusinessMutation(business, actor, mutation);
    const [isolation, lock, guard, write] = batch.map(render);
    query(`INSERT INTO users (id,name,email,email_verified) VALUES ('${user}','Owner','${user}@example.invalid',true);
      INSERT INTO auth_sessions (id,user_id,token,expires_at) VALUES ('${sessionId}','${user}','${sessionId}',clock_timestamp() + interval '1 hour');
      INSERT INTO businesses (id,owner_id,name) VALUES ('${business}','${user}','Test');
      INSERT INTO business_locations (id,business_id,name,slug,address,city,state,postal_code,country_code,latitude,longitude,timezone,phone) VALUES ('${outlet}','${business}','Test','${outlet}','Road','City','State','123','IN',0,0,'Asia/Kolkata','1234567');
      INSERT INTO verifications (type,business_id,status,submitted_by) VALUES ('BUSINESS','${business}','PENDING','${user}');
      INSERT INTO verifications (type,location_id,status,submitted_by) VALUES ('OUTLET','${outlet}','PENDING','${user}');`);
    reviewer = client(`qs_review_${staff.replaceAll("-", "")}`);
    reviewer.write(`BEGIN; SELECT id FROM businesses WHERE id='${business}' FOR NO KEY UPDATE; UPDATE verifications SET status='REJECTED' WHERE business_id='${business}';\n\\echo REVIEW_LOCKED\n`);
    await until(() => reviewer.output.includes("REVIEW_LOCKED"), "review lock");
    writer = client(appName);
    writer.write(`BEGIN; ${isolation}; ${lock}; ${guard}; ${write}; COMMIT;\n\\echo WRITER_DONE\n`);
    await until(() => query(`SELECT count(*) FROM pg_stat_activity WHERE application_name='${appName}' AND wait_event_type='Lock'`) === "1", "staff writer to block");
    reviewer.write("COMMIT;\n\\echo REVIEW_DONE\n");
    await until(() => writer.output.includes("WRITER_DONE"), "staff writer");
    assert.equal(query(`SELECT count(*) FROM staff WHERE id='${staff}'`), "0");
    assert.equal(query(`SELECT count(*) FROM staff_audit_events WHERE target_id='${staff}'`), "0");
  } finally {
    for (const connection of [reviewer, writer]) if (connection) { connection.process.stdin.end("\\q\n"); connection.process.kill(); }
    query(`DELETE FROM staff_audit_events WHERE business_id='${business}'; DELETE FROM staff_locations WHERE business_id='${business}'; DELETE FROM staff WHERE business_id='${business}'; DELETE FROM verifications WHERE business_id='${business}' OR location_id='${outlet}'; DELETE FROM business_locations WHERE id='${outlet}'; DELETE FROM businesses WHERE id='${business}'; DELETE FROM auth_sessions WHERE id='${sessionId}'; DELETE FROM users WHERE id='${user}';`);
  }
});
