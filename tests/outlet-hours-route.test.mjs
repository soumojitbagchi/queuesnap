import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { validateHours } from "../src/lib/hours-request.ts";
import { readSmallJson } from "../src/lib/outlet-request.ts";

function loadRoute(state) {
  const filename = fileURLToPath(new URL("../src/app/api/businesses/[id]/outlets/[outletId]/hours/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/lib/business-mutation-lock") return { executeVerifiedBusinessMutation: async (_id, _actor, query) => { state.queries.push(query); return { rows: state.rows }; } };
    if (id === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.rows }; } } };
    if (id === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    if (id === "@/lib/hours-request") return { validateHours };
    if (id === "@/lib/outlet-request") return { readSmallJson };
    if (id === "@/lib/queue-server") return { queueUuid: /^[0-9a-f-]{36}$/i, queueHeaders: { "Cache-Control": "no-store" }, queueError: (status, error) => Response.json({ error }, { status }), trustedQueueRequest: () => state.trusted };
    return require(id);
  };
  mod._compile(source, filename); return mod.exports;
}

test("hours writes require trusted origin, verified owner scope and valid intervals", async () => {
  const state = { actor: { kind: "verified", userId: "10000000-0000-4000-8000-000000000001" }, trusted: false, queries: [], rows: [] };
  const route = loadRoute(state), ctx = { params: Promise.resolve({ id: "20000000-0000-4000-8000-000000000001", outletId: "30000000-0000-4000-8000-000000000001" }) };
  const request = body => new Request("http://localhost/", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const body = { kind: "weekly", day: 1, closed: false, opening: "22:00", closing: "02:00" };
  assert.equal((await route.PUT(request(body), ctx)).status, 403);
  state.trusted = true; state.actor = { kind: "unauthenticated" };
  assert.equal((await route.PUT(request(body), ctx)).status, 404);
  state.actor = { kind: "verified", userId: "10000000-0000-4000-8000-000000000001" };
  assert.equal((await route.PUT(request({ ...body, closing: "22:00" }), ctx)).status, 400);
  assert.equal(state.queries.length, 0);
  assert.equal((await route.PUT(request(body), ctx)).status, 404);
  assert.match(state.queries[0].text, /b\.owner_id/);
  assert.ok(state.queries[0].values.includes(state.actor.userId));
  state.rows = [{ id: "hours" }];
  assert.equal((await route.PUT(request(body), ctx)).status, 200);
});
