import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

test("outlet overview shows summary and truthful queue state, then hides data on sign-out", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const keys = ["window", "document", "fetch", "IS_REACT_ACT_ENVIRONMENT"], previous = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  let session = { user: { id: "owner", emailVerified: true } }, failure = false;
  const outlet = { id: "outlet", name: "Barasat shop", businessName: "Salon", status: "ACTIVE", businessStatus: "ACTIVE", businessReview: "APPROVED", outletReview: "APPROVED", customerEligible: true, activeServices: 1, waitingCount: 2, queueOpen: true, activeCount: 2, maxQueueSize: 2, hasQueueSettings: true, address: "Station Road", city: "Barasat", state: "West Bengal", postalCode: "700000", countryCode: "IN", latitude: 22.7, longitude: 88.4, phone: "1234567890", timezone: "Asia/Kolkata", hours: [] };
  globalThis.fetch = async () => { if (failure) throw new Error("offline"); return { ok: true, json: async () => ({ outlet }) }; };
  const filename = fileURLToPath(new URL("../src/app/business/[id]/outlets/[outletId]/outlet-overview.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: ({ label }) => React.createElement("p", null, label) };
    if (id === "@/app/outlet-hours") return { OutletHours: () => null };
    if (id === "@/app/staff-roster") return { StaffRoster: () => null };
    if (id === "@/app/staff-audit") return { StaffAudit: () => null };
    if (id === "@/lib/auth-client") return { authClient: { useSession: () => ({ data: session, isPending: false }) } };
    return require(id);
  };
  mod._compile(source, filename); const root = createRoot(dom.window.document.getElementById("app"));
  const render = () => root.render(React.createElement(mod.exports.OutletOverview, { businessId: "business", outletId: "outlet" }));
  try {
    await act(async () => render());
    const body = dom.window.document.body; assert.match(body.textContent, /Station Road/); assert.match(body.textContent, /Queue full/); assert.match(body.textContent, /2 people waiting/); assert.match(body.textContent, /1 available/); assert.match(body.textContent, /haven’t been added yet/);
    failure = true; Object.defineProperty(dom.window.document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => dom.window.document.dispatchEvent(new dom.window.Event("visibilitychange")));
    assert.match(body.textContent, /Status unavailable/); assert.doesNotMatch(body.textContent, /2 people waiting/); assert.match(body.textContent, /Station Road/);
    session = null; await act(async () => render()); assert.match(body.textContent, /Sign in to continue/); assert.doesNotMatch(body.textContent, /Station Road/);
  } finally { await act(() => root.unmount()); dom.window.close(); for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } }
});
