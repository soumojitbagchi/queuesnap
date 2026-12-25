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
  const { sql: text, params } = new PgDialect().sqlToQuery(query);
  return text.replace(/\$(\d+)/g, (_, index) => literal(params[Number(index) - 1]));
}

test("queue and QR mutations write audit events and roll back on audit failure", { skip: !host }, async () => {
  const user = randomUUID(), sessionId = randomUUID(), business = randomUUID(), outlet = randomUUID(), service = randomUUID(), ticket = randomUUID(), requestId = randomUUID();
  const actor = { kind: "verified", userId: user, sessionId }, captured = [];
  const common = {
    "@/db": { db: {} }, "@/lib/businesses-server": { getVerifiedBusinessUser: async () => actor },
    "@/lib/business-mutation-lock": { executeVerifiedBusinessMutation: async (_id, _actor, query) => { captured.push(query); return { rows: [{ id: ticket }] }; } },
    "@/lib/outlet-request": { readSmallJson },
    "@/lib/queue-server": { queueUuid: /^[0-9a-f-]{36}$/i, queueHeaders: {}, queueError: status => new Response(null, { status }), trustedQueueRequest: () => true },
    "@/lib/outlet-qr-server": { qrHoursJoin: sql``, qrWithinHours: sql`true`, qrOutletEligible: sql`true`, qrCanManage: id => sql`b.owner_id = ${id}::uuid` },
  };
  const queue = load("../src/app/api/businesses/[id]/outlets/[outletId]/queue/route.ts", common);
  const context = { params: Promise.resolve({ id: business, outletId: outlet }) };
  const patch = body => new Request("http://localhost/", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  for (const action of [{ action: "open" }, { action: "call", staffId: null }, { action: "complete", ticketId: ticket }, { action: "close" }]) assert.equal((await queue.PATCH(patch(action), context)).status, 200);
  const qr = load("../src/app/api/businesses/[id]/outlets/[outletId]/qr/route.ts", common);
  assert.equal((await qr.DELETE(new Request("http://localhost/", { method: "DELETE" }), context)).status, 200);
  const [open, call, complete, pause, revoke] = captured.map(render);
  let auditQuery;
  const policy = load("../src/lib/outlet-capability-policy.ts", { "server-only": {} });
  const audit = load("../src/app/api/businesses/[id]/outlets/[outletId]/audit/route.ts", {
    "@/db": { db: { execute: async query => { auditQuery = query; return { rows: [{ events: [] }] }; } } },
    "@/lib/businesses-server": { getVerifiedBusinessUser: async () => actor },
    "@/lib/outlet-capability-policy": policy,
    "@/lib/queue-server": common["@/lib/queue-server"],
  });
  assert.equal((await audit.GET(new Request("http://localhost/"), context)).status, 200);
  const script = `BEGIN;
    INSERT INTO users (id,name,email,email_verified) VALUES ('${user}','Owner','${user}@example.invalid',true);
    INSERT INTO businesses (id,owner_id,name) VALUES ('${business}','${user}','Test');
    INSERT INTO business_locations (id,business_id,name,slug,address,city,state,postal_code,country_code,latitude,longitude,timezone,phone) VALUES ('${outlet}','${business}','Test','${outlet}','Road','City','State','123','IN',0,0,'Asia/Kolkata','1234567');
    INSERT INTO verifications (type,business_id,status,submitted_by) VALUES ('BUSINESS','${business}','APPROVED','${user}');
    INSERT INTO verifications (type,location_id,status,submitted_by) VALUES ('OUTLET','${outlet}','APPROVED','${user}');
    INSERT INTO services (id,location_id,name,price,duration_minutes) VALUES ('${service}','${outlet}','Test',1,10);
    ${open};
    UPDATE outlet_queues SET last_number=1,active_count=1 WHERE location_id='${outlet}';
    INSERT INTO queue_tickets (id,location_id,service_id,user_id,request_id,number,customer_name,customer_phone) VALUES ('${ticket}','${outlet}','${service}','${user}','${requestId}',1,'Customer','1234567');
    ${call}; ${complete};
    INSERT INTO outlet_qr_codes (location_id,token,expires_at) VALUES ('${outlet}','${"A".repeat(43)}',clock_timestamp()+interval '1 hour');
    ${revoke};
    ALTER TABLE staff_audit_events ADD CONSTRAINT queuesnap_test_queue_audit_failure CHECK (action <> 'QUEUE_PAUSED') NOT VALID;
    DO $test$ BEGIN BEGIN EXECUTE $stmt$${pause}$stmt$; RAISE EXCEPTION 'audit failure was not enforced'; EXCEPTION WHEN check_violation THEN NULL; END; END $test$;
    SELECT 'queue=' || accepting::text || ',' || active_count::text FROM outlet_queues WHERE location_id='${outlet}';
    SELECT 'ticket=' || status FROM queue_tickets WHERE id='${ticket}';
    SELECT 'events=' || string_agg(action, ',' ORDER BY action) FROM staff_audit_events WHERE business_id='${business}';
    ${render(auditQuery)};
    SELECT 'qr=' || is_active::text FROM outlet_qr_codes WHERE location_id='${outlet}';
    ROLLBACK;`;
  const output = execFileSync("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", script], { env: { ...process.env, PGHOST: host, PGPORT: process.env.QUEUESNAP_TEST_PGPORT ?? "5432", PGDATABASE: process.env.QUEUESNAP_TEST_PGDATABASE ?? "postgres" }, encoding: "utf8" });
  assert.match(output, /queue=true,0/);
  assert.match(output, /ticket=COMPLETED/);
  assert.match(output, /events=QR_REVOKED,QUEUE_OPENED,TICKET_CALLED,TICKET_COMPLETED/);
  assert.match(output, /Ticket 1/);
  assert.match(output, /qr=false/);
});
