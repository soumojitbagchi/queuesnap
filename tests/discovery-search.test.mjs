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
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => id === "@/lib/place-search" ? { parsePlaces } : require(id);
  mod._compile(source, filename); return mod.exports.PlaceSearch;
}

test("unified search distinguishes services and locations and offers ambiguous choices", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const previousEndpoint = process.env.NEXT_PUBLIC_GEOCODER_URL; process.env.NEXT_PUBLIC_GEOCODER_URL = "https://example.test/api/";
  globalThis.fetch = async url => {
    const text = String(url);
    if (text.startsWith("https:")) throw new Error("provider offline");
    const params = new URL(text, "http://localhost").searchParams;
    const q = params.get("q"), location = params.get("location");
    return { ok: true, json: async () => ({ outlets: (q === "haircut" || location === "Barasat" || q === "central" || location === "central") ? [{}] : [] }) };
  };
  const calls = [], root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadComponent(), { onChooseService: q => calls.push(["service", q]), onSearchText: q => calls.push(["area", q]), onChoosePlace: () => {} })));
    assert.equal(dom.window.document.querySelectorAll('input[type="search"]').length, 1);
    async function submit(value) {
      const input = dom.window.document.querySelector('input[type="search"]');
      await act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value); input[Object.keys(input).find(key => key.startsWith("__reactProps$"))].onChange({ target: input }); });
      await act(async () => dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    }
    await submit("haircut"); assert.deepEqual(calls.at(-1), ["service", "haircut"]);
    await submit("Barasat"); assert.deepEqual(calls.at(-1), ["area", "Barasat"]);
    await submit("central");
    assert.match(dom.window.document.body.textContent, /Choose a matching place/);
    const buttons = [...dom.window.document.querySelectorAll('[aria-label="Search choices"] button')];
    assert.equal(buttons.length, 2);
    await act(() => buttons[0].click()); assert.deepEqual(calls.at(-1), ["area", "central"]);
  } finally {
    await act(() => root.unmount()); dom.window.close();
    if (previousEndpoint === undefined) delete process.env.NEXT_PUBLIC_GEOCODER_URL; else process.env.NEXT_PUBLIC_GEOCODER_URL = previousEndpoint;
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});

test("suggestions wait for typing, reuse recent results and apply the selected service", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const requests = [], calls = [];
  globalThis.fetch = async url => { requests.push(String(url)); return { ok: true, json: async () => ({ suggestions: [{ kind: "service", label: "Haircut" }, { kind: "area", label: "Hairford" }] }) }; };
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadComponent(), { onChooseService: q => calls.push(["service", q]), onSearchText: q => calls.push(["area", q]), onChoosePlace: () => {} })));
    const input = dom.window.document.querySelector('input[type="search"]');
    const change = async value => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value); input[Object.keys(input).find(key => key.startsWith("__reactProps$"))].onChange({ target: input }); });
    await change("ha"); await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); }); assert.equal(requests.length, 0);
    await change("hair"); assert.equal(requests.length, 0);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 520)); });
    assert.equal(requests.length, 1); assert.match(requests[0], /suggestions\?q=hair/);
    const list = dom.window.document.querySelector('[aria-label="Suggested services and areas"]');
    assert.ok(list); assert.match(list.textContent, /Haircut/);
    let prevented = false;
    await act(() => input[Object.keys(input).find(key => key.startsWith("__reactProps$"))].onKeyDown({ key: "ArrowDown", preventDefault: () => { prevented = true; } }));
    assert.equal(prevented, true);
    assert.equal(dom.window.document.activeElement, list.querySelector("button"));
    await act(() => list.querySelector("button").click());
    assert.deepEqual(calls, [["service", "Haircut"]]);
    await change("hairx"); await change("hair");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 520)); });
    assert.equal(requests.length, 1, "recent suggestions should come from cache");
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});

test("outdated suggestions are cancelled and cannot overwrite a newer query", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const pending = [];
  globalThis.fetch = (url, options) => new Promise(resolve => pending.push({ url: String(url), signal: options.signal, resolve }));
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadComponent(), { onChooseService: () => {}, onSearchText: () => {}, onChoosePlace: () => {} })));
    const input = dom.window.document.querySelector('input[type="search"]');
    const change = async value => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value); input[Object.keys(input).find(key => key.startsWith("__reactProps$"))].onChange({ target: input }); });
    await change("hair"); await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
    assert.equal(pending.length, 1);
    await change("bar"); assert.equal(pending[0].signal.aborted, true);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
    assert.equal(pending.length, 2);
    await act(async () => pending[1].resolve({ ok: true, json: async () => ({ suggestions: [{ kind: "area", label: "Barasat" }] }) }));
    await act(async () => pending[0].resolve({ ok: true, json: async () => ({ suggestions: [{ kind: "service", label: "Haircut" }] }) }));
    const list = dom.window.document.querySelector('[aria-label="Suggested services and areas"]');
    assert.match(list.textContent, /Barasat/); assert.doesNotMatch(list.textContent, /Haircut/);
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
