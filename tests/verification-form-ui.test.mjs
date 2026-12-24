import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

test("owner sees requested changes and can resubmit verification", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const keys = ["window", "document", "fetch", "FormData", "IS_REACT_ACT_ENVIRONMENT"];
  const previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  let state = "MORE_INFO", posts = 0;
  globalThis.fetch = async (_url, options) => {
    if (options?.method === "POST") { posts++; state = "SUBMITTED"; return { ok: true, json: async () => ({ ok: true }) }; }
    return { ok: true, json: async () => ({ verification: { id: "test", status: "UNDER_REVIEW", state, reviewNote: state === "MORE_INFO" ? "Please clarify your role" : null, details: { contactName: "Owner", contactPhone: "1234567890", businessType: "Salon", description: "Hair care", role: "Owner", link: "" }, businessName: "Salon", ownerName: "Owner", email: "owner@example.test", hasPhoto: false, hasDocument: false } }) };
  };
  const filename = fileURLToPath(new URL("../src/app/verification-form.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename); mod.filename = filename; mod.require = createRequire(filename); mod._compile(source, filename);
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(async () => root.render(React.createElement(mod.exports.VerificationForm, { businessId: "business" })));
    assert.match(dom.window.document.body.textContent, /Please clarify your role/);
    assert.equal(dom.window.document.querySelector('[name="contactName"]').value, "Owner");
    await act(async () => dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(posts, 1); assert.match(dom.window.document.body.textContent, /submitted for review/);
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
