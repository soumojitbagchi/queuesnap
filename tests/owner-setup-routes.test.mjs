import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readOutlet, readSmallJson } from "../src/lib/outlet-request.ts";

const validId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const outletId = "00000000-0000-4000-8000-000000000003";
const outlet = { name: "Main", address: "10 Main Street", city: "Barasat", state: "West Bengal", postalCode: "700124", countryCode: "IN", latitude: 22.72, longitude: 88.48, timezone: "Asia/Kolkata", phone: "1234567890" };

function loadRoute(path, state) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename);
  mod.filename = filename;
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/lib/business-mutation-lock") return { executeVerifiedBusinessMutation: async (_id, _actor, query) => { state.queries.push(query); return { rows: state.rows }; } };
    if (id === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.rows }; } } };
    if (id === "@/lib/auth") return { authOrigins: ["http://localhost:3000"] };
    if (id === "@/lib/business-request") return { hasTrustedOrigin: (request, origin) => request.headers.get("origin") === origin };
    if (id === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    if (id === "@/lib/outlet-request") return { readOutlet };
    if (id === "@/lib/service-request") return { readService: async request => { const body = await readSmallJson(request); return body && body.name === "Haircut" ? body : null; } };
    return require(id);
  };
  mod._compile(source, filename);
  return mod.exports;
}

const request = (body, origin = "http://localhost:3000") => new Request("http://localhost:3000/", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

test("outlet creation checks origin, account, input and database eligibility", async () => {
  const state = { actor: { kind: "unauthenticated" }, queries: [], rows: [] };
  const route = loadRoute("../src/app/api/businesses/[id]/outlets/route.ts", state);
  const context = { params: Promise.resolve({ id: validId }) };
  assert.equal((await route.POST(request(outlet, "http://attacker.test"), context)).status, 403);
  assert.equal((await route.POST(request(outlet), context)).status, 401);
  state.actor = { kind: "unverified" };
  assert.equal((await route.POST(request(outlet), context)).status, 403);
  state.actor = { kind: "verified", userId: actorId };
  assert.equal((await route.POST(request({ ...outlet, latitude: 999 }), context)).status, 400);
  assert.equal(state.queries.length, 0);
  assert.equal((await route.POST(request(outlet), context)).status, 403);
  assert.ok(state.queries[0].values.includes(actorId));
  assert.match(state.queries[0].text, /owner_id.*status = 'ACTIVE'/s);
  assert.match(state.queries[0].text, /'PENDING', 'UNDER_REVIEW', 'APPROVED'/);
  state.rows = [{ id: outletId, name: "Main" }];
  assert.equal((await route.POST(request(outlet), context)).status, 201);
  assert.equal((await route.POST(request({ ...outlet, timezone: "Kolkata" }), context)).status, 201);
  assert.ok(state.queries.at(-1).values.includes("Asia/Kolkata"));
});

test("service creation uses verified owner and outlet eligibility", async () => {
  const state = { actor: { kind: "verified", userId: actorId }, queries: [], rows: [] };
  const route = loadRoute("../src/app/api/businesses/[id]/outlets/[outletId]/services/route.ts", state);
  const context = { params: Promise.resolve({ id: validId, outletId }) };
  const service = { name: "Haircut", description: "", price: "300.00", durationMinutes: 30 };
  assert.equal((await route.POST(request(service, "http://attacker.test"), context)).status, 403);
  assert.equal(state.queries.length, 0);
  assert.equal((await route.POST(request(service), context)).status, 403);
  assert.ok(state.queries[0].values.includes(actorId));
  assert.ok(state.queries[0].values.includes(outletId));
  assert.match(state.queries[0].text, /v.location_id = l.id.*'PENDING', 'UNDER_REVIEW', 'APPROVED'/s);
  state.rows = [{ id: validId }];
  assert.equal((await route.POST(request(service), context)).status, 201);
});
