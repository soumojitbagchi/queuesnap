import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

function loadComponent() {
  const filename = fileURLToPath(new URL("../src/app/customer/outlet/[id]/queue-join.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => id === "@/lib/auth-client" ? { authClient: { useSession: () => ({ data: null }) } } : id === "next/link" ? { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) } : require(id);
  mod._compile(source, filename); return mod.exports.QueueJoin;
}

test("guest join retries an interrupted request with the same id and restores its ticket", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "FormData", "sessionStorage", "fetch", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, sessionStorage: dom.window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(dom.window.crypto, "randomUUID", { value: () => "60000000-0000-4000-8000-000000000001" });
  const requests = []; let joined = false;
  globalThis.fetch = async (url, options = {}) => {
    if (url === "/api/queue/session") return { ok: true };
    if (options.method === "POST") { requests.push(JSON.parse(options.body)); if (requests.length === 1) throw new Error("response lost"); joined = true; return { ok: true, json: async () => ({ ticket: { id: "70000000-0000-4000-8000-000000000001" } }) }; }
    if (url.endsWith("/mine")) return { ok: true, json: async () => ({ tickets: joined ? [{ id: "ticket", number: 1, status: "WAITING", service: "Haircut" }] : [] }) };
    return { ok: true, json: async () => ({ queue: { accepting: true, staff: [] } }) };
  };
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(async () => { root.render(React.createElement(loadComponent(), { outletId: "outlet", services: [{ id: "service", name: "Haircut" }] })); await new Promise(resolve => setTimeout(resolve, 20)); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const form = dom.window.document.querySelector("form"); assert.ok(form);
    form.querySelector('[name="name"]').value = "Visitor"; form.querySelector('[name="phone"]').value = "1234567890"; form.querySelector('[name="serviceId"]').value = "service";
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.match(dom.window.document.body.textContent, /could not be confirmed/i);
    await act(async () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(requests.length, 2); assert.equal(requests[0].requestId, requests[1].requestId);
    assert.match(dom.window.document.body.textContent, /Ticket 1/);
    assert.equal(dom.window.sessionStorage.getItem("xflow-queue-request:outlet"), null);
  } finally { await act(() => root.unmount()); dom.window.close(); for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } }
});

test("queue status failure can be retried without losing entered details", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "FormData", "sessionStorage", "fetch", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, sessionStorage: dom.window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true });
  let statusFails = true;
  globalThis.fetch = async url => {
    if (url.endsWith("/mine")) return { ok: true, json: async () => ({ tickets: [] }) };
    if (statusFails) throw new Error("offline");
    return { ok: true, json: async () => ({ queue: { accepting: true, staff: [] } }) };
  };
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(async () => { root.render(React.createElement(loadComponent(), { outletId: "outlet", services: [{ id: "service", name: "Haircut" }] })); await new Promise(resolve => setTimeout(resolve, 20)); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const name = dom.window.document.querySelector('[name="name"]'); name.value = "Visitor";
    assert.match(dom.window.document.body.textContent, /queue status is unavailable/i);
    assert.equal(dom.window.document.querySelector('button[type="submit"]').disabled, true);
    statusFails = false;
    const retry = [...dom.window.document.querySelectorAll("button")].find(button => button.textContent.includes("Retry queue status"));
    assert.ok(retry);
    await act(async () => retry.click());
    assert.match(dom.window.document.body.textContent, /Accepting customers/);
    assert.equal(dom.window.document.querySelector('button[type="submit"]').disabled, false);
    assert.equal(name.value, "Visitor");
  } finally { await act(() => root.unmount()); dom.window.close(); for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } }
});
