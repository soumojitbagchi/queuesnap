import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { readSmallJson } from "../src/lib/outlet-request.ts";

const filename = fileURLToPath(new URL("../src/lib/service-request.ts", import.meta.url));
const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
const mod = new Module(filename);
mod.filename = filename;
mod.require = id => { if (id === "./outlet-request") return { readSmallJson }; throw new Error(`Unexpected import: ${id}`); };
mod._compile(source, filename);
const { validateService, readService } = mod.exports;
const valid = { name: "Haircut", description: "Standard", price: "300.00", durationMinutes: 30 };

test("validates service duration and decimal price", () => {
  assert.deepEqual(validateService({ ...valid, name: " Haircut " }), valid);
  for (const extra of [{ price: "-1" }, { price: "1.234" }, { price: "10000000000" }, { durationMinutes: 0 }, { durationMinutes: 1.5 }, { durationMinutes: 1441 }, { name: " " }, { description: "\u0000" }, { extra: "value" }]) assert.equal(validateService({ ...valid, ...extra }), null);
});

test("service request enforces JSON and bounded body", async () => {
  assert.equal(await readService(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(valid) })), null);
  assert.equal(await readService(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(5000) })), null);
  assert.deepEqual(await readService(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(valid) })), valid);
});
