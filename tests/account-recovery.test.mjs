import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

function loadRecovery(client, query) {
  const filename = fileURLToPath(new URL("../src/app/customer/(auth)/password-recovery.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "@/lib/auth-client") return { authClient: client };
    if (id === "next/navigation") return { useSearchParams: () => new URLSearchParams(query) };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: () => null };
    return require(id);
  };
  mod._compile(source, filename); return mod.exports.PasswordRecovery;
}

test("password recovery gives a neutral request response and validates confirmation", async () => {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const previous = Object.fromEntries(["window", "document", "FormData", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, FormData: dom.window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  const calls = [], client = { requestPasswordReset: async data => { calls.push(["request", data]); return {}; }, resetPassword: async data => { calls.push(["reset", data]); return {}; } };
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadRecovery(client, ""), { experience: "customer", mode: "request" })));
    dom.window.document.querySelector('[name="email"]').value = "person@example.test";
    await act(async () => dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.deepEqual(calls[0], ["request", { email: "person@example.test", redirectTo: "/customer/reset-password" }]);
    assert.match(dom.window.document.body.textContent, /If an eligible account exists/);
    await act(() => root.render(React.createElement(loadRecovery(client, "token=test-token"), { experience: "customer", mode: "reset" })));
    dom.window.document.querySelector('[name="password"]').value = "newpassword1";
    dom.window.document.querySelector('[name="confirm"]').value = "different1";
    await act(async () => dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(calls.length, 1); assert.match(dom.window.document.body.textContent, /do not match/);
    dom.window.document.querySelector('[name="confirm"]').value = "newpassword1";
    await act(async () => dom.window.document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.deepEqual(calls[1], ["reset", { newPassword: "newpassword1", token: "test-token" }]);
    assert.match(dom.window.document.body.textContent, /password has been reset/);
  } finally { await act(() => root.unmount()); dom.window.close(); for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } }
});
