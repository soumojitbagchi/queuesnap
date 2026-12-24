import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { distanceKm } from "../src/lib/distance.ts";

test("selected location sorts and filters both outlet cards and map", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "fetch", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(dom.window, "isSecureContext", { value: true });
  const previousGeolocation = Object.getOwnPropertyDescriptor(globalThis.navigator, "geolocation");
  const locationCallbacks = [];
  Object.defineProperty(globalThis.navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (success, error) => locationCallbacks.push({ success, error }) } });
  const fixtures = [
    { id: "far", name: "Far shop", business: "Example", address: "Main street", city: "Kolkata", latitude: 22.57, longitude: 88.36, queueAccepting: false },
    { id: "near", name: "Near shop", business: "Example", address: "Station Road", city: "Barasat", latitude: 22.722, longitude: 88.481, queueAccepting: true },
  ];
  const requests = [];
  let failRequest = false;
  globalThis.fetch = async url => { requests.push(String(url)); if (failRequest) throw new Error("offline"); return { ok: true, json: async () => ({ outlets: fixtures }) }; };
  let search, map;
  const filename = fileURLToPath(new URL("../src/app/customer/guest/outlet-list.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: () => null };
    if (id === "@/lib/distance") return { distanceKm };
    if (id === "./outlet-map") return { OutletMap: props => { map = props; return null; } };
    if (id === "./place-search") return { PlaceSearch: props => { search = props; return null; } };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    return require(id);
  };
  mod._compile(source, filename);
  const root = createRoot(dom.window.document.getElementById("app"));
  const doc = dom.window.document;
  const cards = () => [...doc.querySelectorAll(".discovery-list li")].map(li => li.querySelector("h4").textContent);
  try {
    await act(async () => root.render(React.createElement(mod.exports.OutletList)));
    assert.deepEqual(cards(), ["Far shop", "Near shop"]);
    assert.match(doc.body.textContent, /Not accepting customers/);
    assert.match(doc.body.textContent, /Accepting customers/);
    failRequest = true;
    Object.defineProperty(doc, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => doc.dispatchEvent(new dom.window.Event("visibilitychange")));
    assert.deepEqual(cards(), ["Far shop", "Near shop"]);
    assert.equal(doc.querySelectorAll(".discovery-card-queue").length, 2);
    assert.ok([...doc.querySelectorAll(".discovery-card-queue")].every(card => card.textContent.includes("Queue status unavailable")));
    failRequest = false;
    await act(async () => doc.dispatchEvent(new dom.window.Event("visibilitychange")));
    await act(async () => search.onChooseService("haircut"));
    assert.match(doc.body.textContent, /Choose a location for/);
    assert.equal(doc.querySelectorAll(".discovery-list li").length, 0);
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Use my location").click());
    await act(async () => locationCallbacks[0].error({ code: 1 }));
    assert.match(doc.querySelector('[role="alert"]').textContent, /Location permission was denied/);
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Use my location").click());
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Cancel service search").click());
    await act(async () => locationCallbacks[1].success({ coords: { latitude: 22.57, longitude: 88.36 } }));
    assert.equal(map.position, null);
    await act(async () => search.onChooseService("haircut"));
    await act(async () => search.onChoosePlace({ label: "Barasat", latitude: 22.7215, longitude: 88.4819 }));
    assert.deepEqual(cards(), ["Near shop"]);
    assert.match(requests.at(-1), /q=haircut/);
    assert.match(requests.at(-1), /lat=22.7215/);
    assert.match(requests.at(-1), /radius=10/);
    assert.deepEqual(map.outlets.map(outlet => outlet.id), ["near"]);
    const select = doc.querySelector("select");
    assert.equal([...select.options].some(option => option.value === "all"), false);
    // A place or landmark is a geographic point, not necessarily text in an outlet address.
    await act(async () => search.onChoosePlace({ label: "Nabapally, Barasat", latitude: 22.7215, longitude: 88.4819 }));
    const locationRequest = new URL(requests.at(-1), "http://localhost");
    assert.equal(locationRequest.searchParams.get("location"), null);
    assert.equal(locationRequest.searchParams.get("q"), null);
    assert.equal(locationRequest.searchParams.get("radius"), "10");
    assert.deepEqual(cards(), ["Near shop"]);
    assert.deepEqual(map.outlets.map(outlet => outlet.id), ["near"]);
    assert.match(doc.body.textContent, /Showing places near/);
    assert.equal(doc.querySelector("select").value, "10");
    assert.equal([...doc.querySelector("select").options].some(option => option.value === "all"), true);
    await act(async () => search.onSearchText("Barasat"));
    assert.match(requests.at(-1), /location=Barasat/);
    assert.doesNotMatch(requests.at(-1), /q=haircut/);
    assert.equal(map.position, null);
    assert.equal(map.fitResults, true);
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Use my location").click());
    await act(async () => search.onSearchText("Barasat"));
    await act(async () => locationCallbacks[2].success({ coords: { latitude: 22.57, longitude: 88.36 } }));
    assert.equal(map.position, null);
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Use my location").click());
    await act(async () => locationCallbacks[3].success({ coords: { latitude: 22.57, longitude: 88.36 } }));
    assert.match(doc.body.textContent, /Your current location/);
    assert.deepEqual(cards(), ["Far shop", "Near shop"]);
    await act(async () => [...doc.querySelectorAll("button")].find(button => button.textContent === "Clear location").click());
    assert.equal(map.position, null);

  } finally {
    await act(() => root.unmount()); dom.window.close();
    if (previousGeolocation) Object.defineProperty(globalThis.navigator, "geolocation", previousGeolocation); else delete globalThis.navigator.geolocation;
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
