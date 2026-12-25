import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readSmallJson } from "../src/lib/outlet-request.ts";

const outlet = "30000000-0000-4000-8000-000000000001", business = "20000000-0000-4000-8000-000000000001", user = "10000000-0000-4000-8000-000000000001", guest = "50000000-0000-4000-8000-000000000001", ticket = "70000000-0000-4000-8000-000000000001";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function loadRoute(path, state) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  const helpers = { queueHeaders: { "Cache-Control": "no-store" }, queueUuid: uuid, queueError: (status, error = "Request could not be completed.") => Response.json({ error }, { status }), trustedQueueRequest: request => request.headers.get("origin") === "http://localhost:3000", allowQueueRequest: async () => true, getQueueActor: async () => state.actor, getQueueAccess: async () => state.access };
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/lib/business-mutation-lock") { const execute = async (_id, query) => { state.queries.push(query); const next = state.responses.shift(); if (next instanceof Error) throw next; return { rows: next ?? [] }; }; return { executeVerifiedBusinessMutation: (id, _actor, query) => execute(id, query), executeOutletMutation: (id, _access, query) => execute(id, query), executeTicketMutation: (id, _access, query) => execute(id, query) }; }
    if (id === "@/db") return { db: { execute: async query => { state.queries.push(query); const next = state.responses.shift(); if (next instanceof Error) throw next; return { rows: next ?? [] }; } } };
    if (id === "@/lib/queue-server") return helpers;
    if (id === "@/lib/outlet-request") return { readSmallJson };
    if (id === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.owner };
    if (id === "@/lib/outlet-qr-server") return { qrHoursJoin: "hours join", qrWithinHours: "within hours" };
    return require(id);
  };
  mod._compile(source, filename); return mod.exports;
}
const request = (method, body, origin = "http://localhost:3000") => new Request("http://localhost:3000/", { method, headers: { origin, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });

test("join checks origin, actor, fields and approval, and recovers an existing retry", async () => {
  const state = { actor: null, queries: [], responses: [] }, route = loadRoute("../src/app/api/outlets/[id]/queue/route.ts", state), ctx = { params: Promise.resolve({ id: outlet }) };
  const data = { name: "Visitor", phone: "1234567890", serviceId: "40000000-0000-4000-8000-000000000001", preferredStaffId: null, requestId: "60000000-0000-4000-8000-000000000001" };
  assert.equal((await route.POST(request("POST", data, "http://attacker.test"), ctx)).status, 403);
  assert.equal((await route.POST(request("POST", data), ctx)).status, 401);
  state.actor = { kind: "guest", id: guest };
  assert.equal((await route.POST(request("POST", { ...data, phone: "bad" }), ctx)).status, 400);
  assert.equal(state.queries.length, 0);
  state.responses.push([], [{ id: ticket, number: 1, status: "WAITING" }]);
  const response = await route.POST(request("POST", data), ctx);
  assert.equal(response.status, 200); assert.equal((await response.json()).ticket.id, ticket);
  assert.match(state.queries[0].text, /v\.type = 'BUSINESS'.*v\.status = 'APPROVED'/s);
  assert.match(state.queries[0].text, /v\.type = 'OUTLET'.*v\.status = 'APPROVED'/s);
  assert.match(state.queries[0].text, /q\.active_count < e\.max_queue_size/);
  assert.ok(state.queries[1].values.includes(guest));
});

test("owner actions enforce verified ownership and staff preference matching", async () => {
  const state = { owner: { kind: "unauthenticated" }, queries: [], responses: [] }, route = loadRoute("../src/app/api/businesses/[id]/outlets/[outletId]/queue/route.ts", state), ctx = { params: Promise.resolve({ id: business, outletId: outlet }) };
  assert.equal((await route.PATCH(request("PATCH", { action: "open" }), ctx)).status, 401);
  state.owner = { kind: "verified", userId: user }; state.responses.push([]);
  assert.equal((await route.PATCH(request("PATCH", { action: "open" }), ctx)).status, 403);
  assert.ok(state.queries[0].values.includes(user)); assert.match(state.queries[0].text, /b\.owner_id/);
  state.responses.push([{ id: ticket }]);
  assert.equal((await route.PATCH(request("PATCH", { action: "call", staffId: user }), ctx)).status, 200);
  assert.match(state.queries[1].text, /t\.preferred_staff_id = .*FOR UPDATE OF t SKIP LOCKED/s);
});

test("tickets require their actor and waiting status for cancellation", async () => {
  const state = { access: null, queries: [], responses: [] }, route = loadRoute("../src/app/api/queue/tickets/[id]/route.ts", state), ctx = { params: Promise.resolve({ id: ticket }) };
  assert.equal((await route.GET(request("GET"), ctx)).status, 404);
  assert.equal((await route.DELETE(request("DELETE"), ctx)).status, 404);
  state.access = { userId: user, guestId: guest }; state.responses.push([{ id: ticket }]);
  assert.equal((await route.DELETE(request("DELETE"), ctx)).status, 200);
  assert.ok(state.queries[0].values.includes(user)); assert.ok(state.queries[0].values.includes(guest));
  assert.match(state.queries[0].text, /status = 'WAITING'/); assert.match(state.queries[0].text, /active_count = q\.active_count - 1/);
});
