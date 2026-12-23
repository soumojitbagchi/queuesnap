import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { outletPathFromQr } from "../src/lib/qr-payload.ts";

function loadScanner(fake) {
  const filename = fileURLToPath(new URL("../src/app/customer/guest/qr-scanner.tsx", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "@/lib/qr-payload") return { outletPathFromQr };
    if (id === "html5-qrcode") return fake;
    if (id === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
    return require(id);
  };
  mod._compile(source, filename); return mod.exports.QrScanner;
}

function environment() {
  const dom = new JSDOM("<!doctype html><div id=app></div>", { url: "http://localhost/" });
  const prior = Object.fromEntries(["window", "document", "IS_REACT_ACT_ENVIRONMENT"].map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(dom.window, "isSecureContext", { value: true });
  const media = Object.getOwnPropertyDescriptor(globalThis.navigator, "mediaDevices");
  Object.defineProperty(globalThis.navigator, "mediaDevices", { configurable: true, value: { getUserMedia() {} } });
  return { dom, restore: () => { dom.window.close(); if (media) Object.defineProperty(globalThis.navigator, "mediaDevices", media); else delete globalThis.navigator.mediaDevices; for (const [key, value] of Object.entries(prior)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } } };
}

test("camera is released even when closed while permission is pending", async () => {
  const { dom, restore } = environment();
  let resolveStart, stops = 0;
  class FakeScanner {
    constructor() { this.isScanning = false; }
    start() { return new Promise(resolve => { resolveStart = () => { this.isScanning = true; resolve(); }; }); }
    async stop() { stops++; this.isScanning = false; }
    clear() {}
  }
  const root = createRoot(dom.window.document.getElementById("app"));
  const button = text => [...dom.window.document.querySelectorAll("button")].find(el => el.textContent === text);
  try {
    await act(() => root.render(React.createElement(loadScanner({ Html5Qrcode: FakeScanner, Html5QrcodeSupportedFormats: { QR_CODE: 0 } }))));
    await act(() => button("Scan QR code").click());
    await act(async () => { button("Open camera").click(); await Promise.resolve(); });
    assert.ok(resolveStart);
    await act(() => dom.window.document.querySelector('[aria-label="Close QR scanner"]').click());
    await act(async () => { resolveStart(); await Promise.resolve(); await Promise.resolve(); });
    assert.equal(stops, 1);
    assert.equal(button("Scan QR code").disabled, false);
  } finally { await act(() => root.unmount()); restore(); }
});

test("decodes a selected image locally and only links a supported outlet URL", async () => {
  const { dom, restore } = environment();
  const id = "2b3a8c14-4363-42d1-862c-bf5118251b69";
  let reads = 0;
  class FakeScanner { isScanning = false; async scanFile(file, showImage) { reads++; assert.equal(file.type, "image/png"); assert.equal(showImage, false); return `http://localhost/customer/outlet/${id}`; } clear() {} }
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadScanner({ Html5Qrcode: FakeScanner, Html5QrcodeSupportedFormats: { QR_CODE: 0 } }))));
    await act(() => [...dom.window.document.querySelectorAll("button")].find(el => el.textContent === "Scan QR code").click());
    const input = dom.window.document.querySelector('input[type="file"]');
    const file = new dom.window.File(["test"], "qr.png", { type: "image/png" });
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new dom.window.Event("change", { bubbles: true })); });
    assert.equal(reads, 1);
    assert.equal(dom.window.document.querySelector('.qr-result a').getAttribute("href"), `/customer/outlet/${id}`);
  } finally { await act(() => root.unmount()); restore(); }
});

test("duplicate camera scans stop once and never open an external URL", async () => {
  const { dom, restore } = environment();
  let scan, stops = 0;
  class FakeScanner {
    isScanning = false;
    async start(_camera, _config, callback) { this.isScanning = true; scan = callback; }
    async stop() { stops++; this.isScanning = false; }
    clear() {}
  }
  const root = createRoot(dom.window.document.getElementById("app"));
  try {
    await act(() => root.render(React.createElement(loadScanner({ Html5Qrcode: FakeScanner, Html5QrcodeSupportedFormats: { QR_CODE: 0 } }))));
    await act(() => [...dom.window.document.querySelectorAll("button")].find(el => el.textContent === "Scan QR code").click());
    await act(async () => [...dom.window.document.querySelectorAll("button")].find(el => el.textContent === "Open camera").click());
    assert.ok(scan);
    await act(async () => { scan("https://evil.example/one"); scan("https://evil.example/two"); await Promise.resolve(); });
    assert.equal(stops, 1);
    assert.match(dom.window.document.querySelector(".qr-result").textContent, /evil\.example\/one/);
    assert.doesNotMatch(dom.window.document.querySelector(".qr-result").textContent, /evil\.example\/two/);
    assert.equal(dom.window.document.querySelector(".qr-result a"), null);
  } finally { await act(() => root.unmount()); restore(); }
});
