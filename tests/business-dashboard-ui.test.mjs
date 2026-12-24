import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { fetchBusinessDetails } from "../src/lib/fetch-business-details.ts";

function loadDashboard(authClient) {
  const filename = fileURLToPath(new URL("../src/app/business/[id]/business-dashboard.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename);
  mod.filename = filename;
  mod.require = id => {
    if (id === "@/lib/auth-client") return { authClient };
    if (id === "@/app/verification-form") return { VerificationForm: () => null };
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: ({ label }) => React.createElement("p", { role: "status" }, label) };
    if (id === "@/lib/fetch-business-details") return { fetchBusinessDetails };
    if (id === "../../outlet-setup") return { OutletSetup: ({ canCreate }) => React.createElement("p", null, canCreate ? "Outlet setup enabled" : "Outlet setup disabled") };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    return require(id);
  };
  mod._compile(source, filename);
  return mod.exports.BusinessDashboard;
}

test("dashboard displays pending owner setup and hides data after sign-out", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let session = { user: { id: "owner-1", emailVerified: true } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ business: { id: "business-1", name: "Owner’s Shop", status: "ACTIVE", verificationStatus: "PENDING" } }) });
  const Dashboard = loadDashboard({ useSession: () => ({ data: session, isPending: false, refetch: () => {} }) });
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(async () => { root.render(React.createElement(Dashboard, { id: "business-1" })); });
    assert.match(dom.window.document.body.textContent, /Owner’s Shop/);
    assert.match(dom.window.document.body.textContent, /Review: pending/);
    assert.match(dom.window.document.body.textContent, /Outlet setup enabled/);
    session = null;
    await act(async () => { root.render(React.createElement(Dashboard, { id: "business-1" })); });
    assert.match(dom.window.document.body.textContent, /Sign in to continue/);
    assert.doesNotMatch(dom.window.document.body.textContent, /Owner’s Shop/);
  } finally {
    await act(() => root.unmount()); dom.window.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});
