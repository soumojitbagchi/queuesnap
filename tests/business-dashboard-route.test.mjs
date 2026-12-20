import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadRoute(state) {
  const filename = fileURLToPath(new URL("../src/app/api/businesses/[id]/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename);
  mod.filename = filename;
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.rows }; } } };
    if (id === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    return require(id);
  };
  mod._compile(source, filename);
  return mod.exports;
}
const id = "00000000-0000-4000-8000-000000000001", userId = "00000000-0000-4000-8000-000000000002";
const request = new Request("http://localhost/api/businesses/" + id);
const context = { params: Promise.resolve({ id }) };

test("business dashboard requires a verified session and owner-scoped database result", async () => {
  const state = { actor: { kind: "unauthenticated" }, queries: [], rows: [] }, route = loadRoute(state);
  assert.equal((await route.GET(request, context)).status, 401);
  state.actor = { kind: "unverified" };
  assert.equal((await route.GET(request, context)).status, 403);
  assert.equal(state.queries.length, 0);
  state.actor = { kind: "verified", userId };
  const missing = await route.GET(request, context);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get("cache-control"), "no-store");
  assert.ok(state.queries[0].values.includes(userId));
  assert.ok(state.queries[0].values.includes(id));
  assert.match(state.queries[0].text, /b\.owner_id\s*=/);
  state.rows = [{ id, name: "Example", status: "ACTIVE", verificationStatus: "PENDING" }];
  const response = await route.GET(request, context);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).business, state.rows[0]);
});

test("business dashboard rejects invalid identifiers without querying", async () => {
  const state = { actor: { kind: "verified", userId }, queries: [], rows: [] }, route = loadRoute(state);
  assert.equal((await route.GET(request, { params: Promise.resolve({ id: "bad-id" }) })).status, 404);
  assert.equal(state.queries.length, 0);
});
