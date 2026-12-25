import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadRoute(state) {
  const filename = fileURLToPath(new URL("../src/app/api/businesses/[id]/outlets/[outletId]/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = name => {
    if (name === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (name === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.rows }; } } };
    if (name === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    if (name === "@/lib/outlet-qr-server") return { qrHoursJoin: "hours join", qrWithinHours: "within hours" };
    return require(name);
  };
  mod._compile(source, filename); return mod.exports;
}
const id = "00000000-0000-4000-8000-000000000001", outletId = "00000000-0000-4000-8000-000000000002", userId = "00000000-0000-4000-8000-000000000003";
const request = new Request("http://localhost/"), ctx = { params: Promise.resolve({ id, outletId }) };
test("outlet overview requires verified ownership and validates both IDs", async () => {
  const state = { actor: { kind: "unauthenticated" }, queries: [], rows: [] }, route = loadRoute(state);
  assert.equal((await route.GET(request, ctx)).status, 401);
  state.actor = { kind: "unverified" }; assert.equal((await route.GET(request, ctx)).status, 403);
  state.actor = { kind: "verified", userId };
  assert.equal((await route.GET(request, { params: Promise.resolve({ id, outletId: "bad" }) })).status, 404);
  assert.equal(state.queries.length, 0);
  assert.equal((await route.GET(request, ctx)).status, 404);
  const query = state.queries[0]; assert.ok(query.values.includes(userId)); assert.ok(query.values.includes(id)); assert.ok(query.values.includes(outletId));
  assert.match(query.text, /b\.owner_id\s*=/); assert.match(query.text, /l\.id\s*=/); assert.match(query.text, /t\.status = 'WAITING'/);
  state.rows = [{ id: outletId, hours: [] }]; const response = await route.GET(request, ctx);
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual((await response.json()).outlet, state.rows[0]);
});
