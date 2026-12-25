import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readSmallJson } from "../src/lib/outlet-request.ts";

function loadRoute(state) {
  const filename = fileURLToPath(new URL("../src/app/api/businesses/[id]/outlets/[outletId]/staff/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = name => {
    if (name === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (name === "@/db") return { db: { execute: async query => { state.queries.push(query); if (state.failure) throw new Error("database"); return { rows: state.rows }; } } };
    if (name === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    if (name === "@/lib/business-mutation-lock") return { executeVerifiedBusinessMutation: async (businessId, actor, query) => { state.lock = { businessId, actor }; state.queries.push(query); return { rows: state.rows }; } };
    if (name === "@/lib/outlet-request") return { readSmallJson };
    if (name === "@/lib/outlet-capability-policy") return { outletCapabilityPredicate: (actor, request) => { state.policy = { actor, request }; return "capability"; } };
    if (name === "@/lib/queue-server") return {
      queueUuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      queueHeaders: { "Cache-Control": "private, no-store" },
      queueError: (status, message) => Response.json({ error: message }, { status }),
      trustedQueueRequest: () => state.trusted,
    };
    return require(name);
  };
  mod._compile(source, filename); return mod.exports;
}
const id = "00000000-0000-4000-8000-000000000001", outletId = "00000000-0000-4000-8000-000000000002", userId = "00000000-0000-4000-8000-000000000003";
const request = new Request("http://localhost/"), ctx = { params: Promise.resolve({ id, outletId }) };

test("roster rejects invalid IDs and unauthenticated or unverified users", async () => {
  const state = { actor: { kind: "unauthenticated" }, rows: [], queries: [] }, route = loadRoute(state);
  assert.equal((await route.GET(request, { params: Promise.resolve({ id, outletId: "invalid" }) })).status, 404);
  assert.equal((await route.GET(request, ctx)).status, 401);
  state.actor = { kind: "unverified" };
  assert.equal((await route.GET(request, ctx)).status, 403);
  assert.equal(state.queries.length, 0);
});

test("staff creation requires a trusted verified owner and atomically creates assignment and audit", async () => {
  const state = { actor: { kind: "verified", userId, sessionId: id }, trusted: false, rows: [], queries: [] }, route = loadRoute(state);
  const post = data => new Request("http://localhost/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const body = { name: "Sam", requestId: "00000000-0000-4000-8000-000000000004" };
  assert.equal((await route.POST(post(body), ctx)).status, 403);
  state.trusted = true; state.actor = { kind: "unauthenticated" };
  assert.equal((await route.POST(post(body), ctx)).status, 401);
  state.actor = { kind: "verified", userId, sessionId: id };
  assert.equal((await route.POST(post({ ...body, name: "" }), ctx)).status, 400);
  assert.equal(state.queries.length, 0);
  assert.equal((await route.POST(post(body), ctx)).status, 409);
  assert.equal(state.lock.businessId, id);
  assert.match(state.queries[0].text, /b\.owner_id/);
  assert.match(state.queries[0].text, /INSERT INTO staff_locations/);
  assert.match(state.queries[0].text, /INSERT INTO staff_audit_events/);
  state.rows = [{ id: body.requestId, created: true }];
  assert.equal((await route.POST(post(body), ctx)).status, 201);
  state.rows = [{ id: body.requestId, created: false }];
  assert.equal((await route.POST(post(body), ctx)).status, 200);
});

test("only a verified owner can rename a scoped staff profile, with an audit event", async () => {
  const state = { actor: { kind: "verified", userId, sessionId: id }, trusted: true, rows: [], queries: [] }, route = loadRoute(state);
  const patch = data => new Request("http://localhost/", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const body = { staffId: "00000000-0000-4000-8000-000000000004", name: "Samuel" };
  assert.equal((await route.PATCH(patch(body), ctx)).status, 404);
  assert.match(state.queries[0].text, /b\.owner_id/);
  assert.match(state.queries[0].text, /sl\.location_id = l\.id/);
  assert.match(state.queries[0].text, /STAFF_RENAMED/);
  state.rows = [{ id: body.staffId }];
  assert.equal((await route.PATCH(patch(body), ctx)).status, 200);
  state.trusted = false;
  assert.equal((await route.PATCH(patch(body), ctx)).status, 403);
});

test("roster checks scoped capability in the data statement and returns only authorized outlet results", async () => {
  const state = { actor: { kind: "verified", userId }, rows: [], queries: [] }, route = loadRoute(state);
  assert.equal((await route.GET(request, ctx)).status, 404);
  const query = state.queries[0];
  assert.deepEqual(state.policy, { actor: state.actor, request: { action: "STAFF_MANAGE" } });
  assert.ok(query.values.includes(id)); assert.ok(query.values.includes(outletId)); assert.ok(query.values.includes("capability"));
  assert.match(query.text, /sl\.location_id = l\.id AND sl\.business_id = b\.id/);
  assert.match(query.text, /st\.business_id = b\.id/);
  const staff = [{ id, name: "Sam", isActive: true, assignmentActive: false, availability: null }];
  state.rows = [{ staff }];
  const response = await route.GET(request, ctx);
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), { staff });
  state.failure = true; assert.equal((await route.GET(request, ctx)).status, 503);
});
