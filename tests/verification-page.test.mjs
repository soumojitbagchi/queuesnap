import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";

// Render the real shared page, replacing only the auth and Next boundaries.
function loadPage(authClient, searchParams) {
  const filename = fileURLToPath(new URL("../src/app/customer/(auth)/verification-page.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const componentModule = new Module(filename);
  const require = createRequire(filename);
  componentModule.filename = filename;
  componentModule.require = (id) => {
    if (id === "@/lib/auth-client") return { authClient };
    if (id === "next/navigation") return { useSearchParams: () => searchParams };
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    return require(id);
  };
  componentModule._compile(source, filename);
  return componentModule.exports.VerificationPage;
}

const hint = "Sign in to check your account’s verification status.";
const user = (emailVerified) => ({ id: "user-1", email: "alex@example.com", emailVerified });

for (const experience of ["business", "customer"]) {
  for (const [sessionName, session] of [
    ["anonymous", null],
    ["unverified", { user: user(false) }],
    ["verified", { user: user(true) }],
  ]) {
    for (const [queryName, query] of [
      ["no callback", ""],
      ["verified callback", "?verified=1"],
      ["invalid callback", "?error=invalid_token"],
      ["conflicting callback", "?verified=1&error=invalid_token"],
    ]) {
      test(`${experience} ${sessionName} session with ${queryName}`, async () => {
        const dom = new JSDOM("<!doctype html><html><body><div id=app></div></body></html>", { url: `http://localhost/${experience}/verify-email${query}` });
        const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
        globalThis.window = dom.window;
        globalThis.document = dom.window.document;
        globalThis.IS_REACT_ACT_ENVIRONMENT = true;
        const authClient = {
          useSession: () => ({ data: session, isPending: false }),
          sendVerificationEmail: async () => { throw new Error("Unexpected resend"); },
        };
        const Page = loadPage(authClient, new URLSearchParams(query));
        const container = dom.window.document.getElementById("app");
        const root = createRoot(container);
        try {
          await act(() => root.render(React.createElement(Page, { experience })));
          assert.equal(container.querySelector("h1")?.textContent, "Check your email.");
          assert.doesNotMatch(container.textContent, /Email verification complete/i);
          const hasError = query.includes("error=");
          const hasVerified = query.includes("verified=");
          if (hasVerified && !hasError) assert.ok(container.textContent.includes(hint));
          else assert.ok(!container.textContent.includes(hint));
          const alert = container.querySelector('[role="alert"]');
          if (hasError) assert.match(alert?.textContent ?? "", /invalid or has expired/i);
          else assert.equal(alert, null);
          const resend = [...container.querySelectorAll("button")].find((button) => button.textContent === "Resend verification email");
          if (sessionName !== "verified") {
            assert.ok(resend, "anonymous and unverified users must be able to resend");
            assert.equal(resend.disabled, false);
            const input = container.querySelector('input[name="email"]');
            assert.ok(input);
            assert.equal(input.value, session?.user.email ?? "");
          }
          assert.equal(container.querySelector("a")?.getAttribute("href"), `/${experience}`);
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
  }
}
