import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

// Compile the real TSX components with the project's TypeScript dependency. Only
// the auth boundary and Next's navigation wrapper are replaced for these tests.
function loadChoice(file, authClient) {
  const filename = fileURLToPath(new URL(`../src/app/${file}-choice.tsx`, import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const componentModule = new Module(filename);
  const require = createRequire(filename);
  componentModule.filename = filename;
  componentModule.require = (id) => {
    if (id === "@/lib/auth-client") return { authClient };
    if (id === "@/app/loading-skeleton") return { LoadingSkeleton: ({ label }) => React.createElement("p", { role: "status" }, label) };
    if (id === "@/app/staff-qr-outlets") return { StaffQrOutlets: () => null };
    if (id === "./outlet-setup") return { OutletSetup: () => null };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    return require(id);
  };
  componentModule._compile(source, filename);
  return componentModule.exports[file === "business" ? "BusinessChoice" : "CustomerChoice"];
}

for (const kind of ["business", "customer"]) {
  test(`${kind} session error offers recovery and resolves to signed out`, async () => {
    const dom = new JSDOM("<!doctype html><html><body><div id=app></div></body></html>", { url: "http://localhost/" });
    const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    let sessionState = { data: null, isPending: false, isRefetching: false, error: new Error("offline") };
    const calls = [];
    const refetch = (...args) => { calls.push(args); };
    const Component = loadChoice(kind, { useSession: () => ({ ...sessionState, refetch }) });
    const container = dom.window.document.getElementById("app");
    const root = createRoot(container);
    const render = async () => act(() => root.render(React.createElement(Component)));
    const links = () => Object.fromEntries([...container.querySelectorAll("a")].map((link) => [link.textContent.trim(), link.getAttribute("href")]));
    const expectedLinks = {
      "Sign in": `/${kind}/sign-in`,
      "Create an account": `/${kind}/sign-up`,
      ...(kind === "customer" ? { "Continue as guest": "/customer/guest" } : {}),
    };
    try {
      await render();
      assert.match(container.querySelector('[role="alert"]').textContent, /sign-in status is unknown/i);
      assert.deepEqual(links(), expectedLinks);
      assert.doesNotMatch(container.textContent, /Signed in as/);
      const retry = container.querySelector("button");
      assert.equal(retry.textContent, "Try again");
      await act(() => retry.click());
      assert.deepEqual(calls, kind === "business" ? [[{ query: { disableCookieCache: true } }]] : [[]]);

      sessionState = { ...sessionState, isRefetching: true };
      await render();
      assert.equal(container.querySelector("button").textContent, "Checking…");
      assert.equal(container.querySelector("button").disabled, true);
      await act(() => container.querySelector("button").click());
      assert.equal(calls.length, 1);

      sessionState = { ...sessionState, error: null, isRefetching: false };
      await render();
      assert.equal(container.querySelector('[role="alert"]'), null);
      assert.deepEqual(links(), expectedLinks);
      assert.doesNotMatch(container.textContent, /Signed in as/);

      // A later successful retry may instead identify a signed-in user.
      sessionState = { ...sessionState, data: { user: { id: "user-1", name: "Alex", email: "alex@example.com", emailVerified: false } } };
      await render();
      assert.match(container.textContent, /Signed in as\s+Alex/);
      assert.equal(container.querySelector('[role="alert"]'), null);
      assert.equal(links()["Continue as guest"], undefined);
      assert.match(container.querySelector("button").textContent, /Sign out/);
    } finally {
      await act(() => root.unmount());
      dom.window.close();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      }
    }
  });
}
