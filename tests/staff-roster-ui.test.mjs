import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

function component() {
  const filename = fileURLToPath(new URL("../src/app/staff-roster.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename; mod.require = require;
  mod._compile(source, filename); return mod.exports.StaffRoster;
}

test("adding staff preserves the request ID after an interrupted response", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const keys = ["window", "document", "FormData", "fetch", "IS_REACT_ACT_ENVIRONMENT"], previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(dom.window.crypto, "randomUUID", { value: () => "60000000-0000-4000-8000-000000000001" });
  const requests = []; let saved = false;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === "POST") { requests.push(JSON.parse(options.body)); if (requests.length === 1) throw new Error("response lost"); saved = true; return { ok: true, json: async () => ({ staff: { id: requests[0].requestId } }) }; }
    return { ok: true, json: async () => ({ staff: saved ? [{ id: requests[0].requestId, name: "Sam", isActive: true, assignmentActive: true, availability: null }] : [] }) };
  };
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(async () => { root.render(React.createElement(component(), { businessId: "business", outletId: "outlet" })); await new Promise(resolve => setTimeout(resolve, 20)); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const form = dom.window.document.querySelector("form"), input = form.querySelector("input");
    await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, "Sam"); input.dispatchEvent(new dom.window.Event("input", { bubbles: true })); });
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.match(dom.window.document.body.textContent, /could not confirm/i);
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(requests.length, 2); assert.equal(requests[0].requestId, requests[1].requestId);
    assert.match(dom.window.document.body.textContent, /Staff member added/);
  } finally { await act(() => root.unmount()); dom.window.close(); for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } }
});
