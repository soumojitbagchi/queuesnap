import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { distanceKm } from "../src/lib/distance.ts";

function loadRoute(state) {
  const filename = fileURLToPath(new URL("../src/app/api/outlets/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/db") return { db: { execute: async query => { state.query = query; return { rows: state.rows }; } } };
    if (id === "@/lib/distance") return { distanceKm };
    if (id === "@/lib/sample-outlets") return { sampleOutlets: [], sampleOutletsEnabled: () => false };
    if (id === "@/lib/outlet-qr-server") return { qrHoursJoin: "hours join", qrWithinHours: "within hours" };
    return require(id);
  };
  mod._compile(source, filename);
  return mod.exports.GET;
}

test("outlet search validates inputs and filters approved outlets before pagination", async () => {
  const state = { rows: Array.from({ length: 51 }, (_, i) => ({ id: String(i), name: `Outlet ${i}` })) };
  const get = loadRoute(state);
  for (const query of ["lat=91&lng=0", "lat=22", "lat=&lng=0", "radius=5", "offset=-1", "q=" + "x".repeat(101), "location=" + "x".repeat(161)]) {
    assert.equal((await get(new Request(`http://localhost/api/outlets?${query}`))).status, 400);
  }
  assert.equal(state.query, undefined);
  const response = await get(new Request("http://localhost/api/outlets?q=haircut&location=Barasat&lat=22.72&lng=88.48&radius=5&offset=50"));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.outlets.length, 50);
  assert.equal(body.hasMore, true);
  assert.ok(state.query.values.includes("haircut"));
  assert.ok(state.query.values.includes("Barasat"));
  assert.ok(state.query.values.includes(22.72));
  assert.ok(state.query.values.includes(5));
  assert.ok(state.query.values.includes(50));
  assert.match(state.query.text, /s\.is_active.*lower\(s\.name\)/s);
  assert.match(state.query.text, /v\.type = 'BUSINESS'.*v\.status = 'APPROVED'/s);
  assert.match(state.query.text, /v\.type = 'OUTLET'.*v\.status = 'APPROVED'/s);
  assert.match(state.query.text, /distance <= .*ORDER BY distance.*LIMIT .*OFFSET/s);
});
