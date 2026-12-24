"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { outletPathFromQr } from "@/lib/qr-payload";

type Phase = "idle" | "starting" | "scanning" | "reading" | "stopping";

export function QrScanner() {
  const id = `qr-reader-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const scanner = useRef<Html5Qrcode | null>(null);
  const task = useRef<Promise<void> | null>(null);
  const releasing = useRef<Promise<void> | null>(null);
  const sequence = useRef(0);
  const alive = useRef(false);
  const accepted = useRef(false);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [decoded, setDecoded] = useState("");
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");

  const release = useCallback(async () => {
    sequence.current++;
    if (releasing.current) return releasing.current;
    const pending = task.current;
    const job = (async () => {
      if (pending) await pending.catch(() => {});
      const instance = scanner.current;
      if (instance) {
        try { if (instance.isScanning) await instance.stop(); } catch {
          const stream = document.getElementById(id)?.querySelector("video")?.srcObject as MediaStream | null | undefined;
          if (stream && typeof stream.getTracks === "function") stream.getTracks().forEach(track => track.stop());
        }
        try { instance.clear(); } catch { /* No remaining preview. */ }
        if (scanner.current === instance) scanner.current = null;
      }
    })();
    releasing.current = job;
    try { await job; } finally { if (releasing.current === job) releasing.current = null; }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; void release(); };
  }, [release]);

  async function close() {
    setOpen(false); setPhase("stopping"); setError(""); setDecoded("");
    await release();
    if (alive.current) setPhase("idle");
  }

  async function startCamera() {
    if (phase !== "idle" || task.current || releasing.current) return;
    setError(""); setDecoded(""); accepted.current = false;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { setError("Camera access needs HTTPS or localhost and a supported browser. You can choose a QR image instead."); return; }
    const operation = ++sequence.current;
    setPhase("starting");
    const job = (async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (operation !== sequence.current) return;
        const instance = new Html5Qrcode(id, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
        scanner.current = instance;
        await instance.start({ facingMode: "environment" }, { fps: 8, qrbox: (width, height) => { const size = Math.floor(Math.min(width, height) * 0.7); return { width: size, height: size }; } }, text => {
          if (operation !== sequence.current || accepted.current) return;
          accepted.current = true; setDecoded(text.slice(0, 4096)); setOrigin(window.location.origin); setPhase("stopping");
          void release().then(() => { if (alive.current) setPhase("idle"); });
        }, () => {});
        if (operation === sequence.current && alive.current) setPhase("scanning");
      } catch {
        if (operation === sequence.current && alive.current) { setError("Could not open the camera. Check camera permission or choose a QR image instead."); setPhase("stopping"); void release().then(() => { if (alive.current) setPhase("idle"); }); }
      }
    })();
    task.current = job;
    try { await job; } finally { if (task.current === job) task.current = null; }
  }

  async function stopCamera() {
    setPhase("stopping");
    await release();
    if (alive.current) setPhase("idle");
  }

  async function readImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
    if (!file || phase === "starting" || phase === "reading" || phase === "stopping") return;
    setError(""); setDecoded(""); setPhase("stopping");
    const cleanup = release();
    const afterRelease = sequence.current;
    await cleanup;
    if (!alive.current || sequence.current !== afterRelease) return;
    if (!file.type.startsWith("image/") || file.size === 0 || file.size > 10 * 1024 * 1024) { setError("Choose an image under 10 MB."); setPhase("idle"); return; }
    const operation = ++sequence.current;
    setPhase("reading");
    const job = (async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (operation !== sequence.current) return;
        const instance = new Html5Qrcode(id, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
        scanner.current = instance;
        const text = await instance.scanFile(file, false);
        if (operation === sequence.current && alive.current) { setDecoded(text.slice(0, 4096)); setOrigin(window.location.origin); }
      } catch {
        if (operation === sequence.current && alive.current) setError("Could not read a QR code from this image. Try a clearer image.");
      } finally {
        if (operation === sequence.current) { try { scanner.current?.clear(); } catch {} scanner.current = null; if (alive.current) setPhase("idle"); }
      }
    })();
    task.current = job;
    try { await job; } finally { if (task.current === job) task.current = null; }
  }

  const outletPath = decoded && origin ? outletPathFromQr(decoded, origin) : null;
  const busy = phase === "starting" || phase === "reading" || phase === "stopping";
  return <section className="qr-scanner" aria-label="Scan a QR code">
    {!open && <button type="button" className="business-secondary qr-open" disabled={phase === "stopping"} onClick={() => { setOpen(true); setError(""); setDecoded(""); }}>Scan QR code</button>}
    <div className="qr-panel" hidden={!open}>
      <div className="qr-heading"><div><h2>Scan a QR code</h2><p>Use your camera or choose an image. Scanning happens on your device.</p></div><button type="button" className="qr-close" onClick={() => void close()} aria-label="Close QR scanner">×</button></div>
      <div id={id} className="qr-reader" aria-label="Camera preview" />
      <div className="qr-controls">{phase === "scanning" ? <button type="button" className="business-secondary" onClick={() => void stopCamera()}>Stop camera</button> : <button type="button" className="business-primary" disabled={busy} onClick={() => void startCamera()}>{phase === "starting" ? "Opening camera…" : "Open camera"}</button>}<label className={`business-secondary qr-file${busy ? " is-disabled" : ""}`}>Choose QR image<input type="file" accept="image/*" disabled={busy} onChange={event => void readImage(event)} /></label></div>
      {phase === "scanning" && <p role="status">Point your camera at a QR code.</p>}{phase === "reading" && <p role="status">Reading QR image…</p>}{phase === "stopping" && <p role="status">Stopping camera…</p>}
      {error && <p role="alert" className="auth-error">{error}</p>}
      {decoded && <div className="qr-result" role="status"><strong>QR code read</strong>{outletPath ? <><p>This code contains an XFlow outlet link.</p>{outletPath.startsWith("/q/") ? <a href={outletPath} className="business-primary">View outlet</a> : <Link href={outletPath} className="business-primary">View outlet</Link>}</> : <><p>This code is not a recognized outlet link. Its content won’t be opened automatically.</p><pre>{decoded}</pre></>}</div>}
    </div>
  </section>;
}
