import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { normalizeOutletTimezone } from "../src/lib/outlet-request.ts";

test("outlet location must be confirmed before the selected coordinates are saved", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "FormData", "fetch", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  const posts = [];
  globalThis.fetch = async (_url, options) => {
    if (options?.method === "POST") { posts.push(JSON.parse(options.body)); return { ok: true }; }
    return { ok: true, json: async () => ({ outlets: [] }) };
  };
  let picker;
  const filename = fileURLToPath(new URL("../src/app/outlet-setup.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename);
  mod.filename = filename;
  mod.require = id => {
    if (id === "./outlet-location-picker") return { OutletLocationPicker: props => { picker = props; return null; } };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    if (id === "./service-setup") return { ServiceSetup: () => null };
    if (id === "./verification-form") return { VerificationForm: () => null };
    if (id === "./owner-queue") return { OwnerQueue: () => null };
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: ({ label }) => React.createElement("p", { role: "status" }, label) };
    if (id === "@/lib/outlet-request") return { normalizeOutletTimezone };
    return require(id);
  };
  mod._compile(source, filename);
  const root = createRoot(dom.window.document.getElementById("app"));
  const props = element => element[Object.keys(element).find(key => key.startsWith("__reactProps$"))];
  try {
    await act(async () => root.render(React.createElement(mod.exports.OutletSetup, { businessId: "owner-business", canCreate: true })));
    const details = dom.window.document.querySelector("details");
    await act(async () => { details.open = true; props(details).onToggle({ currentTarget: details }); });
    await act(async () => picker.onChange({ latitude: 22.722, longitude: 88.481 }, "suggested"));
    const form = dom.window.document.querySelector("form");
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(posts.length, 0);
    assert.match(dom.window.document.body.textContent, /Select and confirm/);
    const checkbox = dom.window.document.querySelector('input[type="checkbox"]');
    await act(async () => props(checkbox).onChange({ target: { checked: true } }));
    const timezone = dom.window.document.querySelector('[name="timezone"]');
    timezone.focus = () => {};
    timezone.value = "Not/A_Zone";
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(posts.length, 0);
    assert.match(dom.window.document.body.textContent, /Enter a valid timezone/);
    timezone.value = "Kolkata";
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(posts.length, 1);
    assert.equal(posts[0].latitude, 22.722);
    assert.equal(posts[0].longitude, 88.481);
    assert.equal(posts[0].timezone, "Asia/Kolkata");
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
