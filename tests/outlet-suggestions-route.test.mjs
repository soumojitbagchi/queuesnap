import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

test("suggestions only query eligible outlets and deduplicate service and area labels", async () => {
  const state = { calls: 0, query: null };
  const filename = fileURLToPath(new URL("../src/app/api/outlets/suggestions/route.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/db") return { db: { execute: async query => { state.calls++; state.query = query; return { rows: [{ kind: "service", label: "Haircut" }, { kind: "service", label: "haircut" }, { kind: "area", label: "Hairford" }] }; } } };
    if (id === "@/lib/sample-outlets") return { sampleOutlets: [], sampleOutletsEnabled: () => false };
    return require(id);
  };
  mod._compile(source, filename);
  assert.deepEqual(await (await mod.exports.GET(new Request("http://localhost/api/outlets/suggestions?q=ha"))).json(), { suggestions: [] });
  assert.equal(state.calls, 0);
  const response = await mod.exports.GET(new Request("http://localhost/api/outlets/suggestions?q=hair"));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.suggestions, [{ kind: "area", label: "Hairford" }, { kind: "service", label: "Haircut" }]);
  assert.match(state.query.text, /v\.type = 'BUSINESS'.*v\.status = 'APPROVED'/s);
  assert.match(state.query.text, /v\.type = 'OUTLET'.*v\.status = 'APPROVED'/s);
  assert.match(state.query.text, /s\.is_active/);
  assert.ok(state.query.values.includes("hair"));
});
