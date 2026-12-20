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

function loadComponent() {
  const filename = fileURLToPath(new URL("../src/app/customer/guest/place-search.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: filename }).outputText;
  const mod = new Module(filename);
  const require = createRequire(filename);
  mod.filename = filename;
  mod.require = id => id === "@/lib/place-search" ? { parsePlaces } : require(id);
  mod._compile(source, filename);
  return mod.exports.PlaceSearch;
}

test("one search offers outlet results even when the place provider fails", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = async () => { throw new Error("offline"); };
  const previousEndpoint = process.env.NEXT_PUBLIC_GEOCODER_URL;
  process.env.NEXT_PUBLIC_GEOCODER_URL = "https://example.test/api/";
  const calls = [];
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadComponent(), { outlets: [{ id: "one", name: "Central Salon", business: "Example", city: "Kolkata", address: "Main Street" }], onChoosePlace: () => {}, onChooseOutlet: id => calls.push(id) })));
    const input = dom.window.document.querySelector('input[type="search"]');
    assert.equal(dom.window.document.querySelectorAll('input[type="search"]').length, 1);
    await act(() => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, "central");
      const propsKey = Object.keys(input).find(key => key.startsWith("__reactProps$"));
      input[propsKey].onChange({ target: input });
    });
    await act(async () => { dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })); });
    assert.match(dom.window.document.body.textContent, /Place search is unavailable/);
    const match = dom.window.document.querySelector('[aria-label="Matching outlets"] button');
    assert.ok(match);
    await act(() => match.click());
    assert.deepEqual(calls, ["one"]);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    if (previousEndpoint === undefined) delete process.env.NEXT_PUBLIC_GEOCODER_URL;
    else process.env.NEXT_PUBLIC_GEOCODER_URL = previousEndpoint;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
