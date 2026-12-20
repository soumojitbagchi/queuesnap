import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { parsePlaces } from "../src/lib/place-search.ts";

test("an entered address suggests a pin and disabling suggestions stops a pending lookup", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "fetch", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  const env = { NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_MAP_STYLE_URL: process.env.NEXT_PUBLIC_MAP_STYLE_URL, NEXT_PUBLIC_GEOCODER_URL: process.env.NEXT_PUBLIC_GEOCODER_URL };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  Object.assign(process.env, { NODE_ENV: "test", NEXT_PUBLIC_MAP_STYLE_URL: "", NEXT_PUBLIC_GEOCODER_URL: "https://geocoder.example/api" });
  let requests = 0;
  globalThis.fetch = async () => { requests++; return { ok: true, json: async () => ({ features: [{ geometry: { type: "Point", coordinates: [88.48, 22.72] }, properties: { name: "Main Street", city: "Barasat" } }] }) }; };
  const filename = fileURLToPath(new URL("../src/app/outlet-location-picker.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => id === "@/lib/place-search" ? { parsePlaces } : require(id);
  mod._compile(source, filename);
  const changes = [];
  const root = createRoot(dom.window.document.getElementById("app"));
  const render = autoSuggest => root.render(React.createElement(mod.exports.OutletLocationPicker, { address: "Main Street, Barasat", value: null, autoSuggest, onChange: (...args) => changes.push(args) }));
  try {
    await act(async () => render(true));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1900)); });
    assert.equal(requests, 1);
    assert.deepEqual(changes, [[{ latitude: 22.72, longitude: 88.48 }, "suggested"]]);
    await act(async () => render(false));
    await act(async () => render(true));
    await act(async () => render(false));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1900)); });
    assert.equal(requests, 1);
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
    for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
