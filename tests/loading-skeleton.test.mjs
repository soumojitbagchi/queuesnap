import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const filename = fileURLToPath(new URL("../src/app/loading-skeleton.tsx", import.meta.url));
const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: filename }).outputText;
const mod = new Module(filename); mod.filename = filename; mod.require = createRequire(filename); mod._compile(source, filename);

test("loading skeletons announce their state without presenting placeholder controls", () => {
  for (const variant of ["page", "dashboard", "discovery", "details", "auth", "compact", "list"]) {
    const html = renderToStaticMarkup(React.createElement(mod.exports.LoadingSkeleton, { variant, label: "Loading content…" }));
    assert.match(html, /role="status"/);
    assert.match(html, /aria-label="Loading content…"/);
    assert.match(html, /aria-hidden="true"/);
    assert.doesNotMatch(html, /<(?:button|input|a)(?:\s|>)/);
  }
});
