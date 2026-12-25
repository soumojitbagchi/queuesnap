"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
type Qr = { name: string; timezone: string; canGenerate: boolean; token: string | null; expiresAt: string | null };
export function OutletQrManager(props: { businessId: string; outletId: string }) {
  const { data } = authClient.useSession();
  return <OutletQrManagerContent key={data?.user?.id ?? "signed-out"} {...props} />;
}
function OutletQrManagerContent({ businessId, outletId }: { businessId: string; outletId: string }) {
  const { data: session, isPending, error: sessionError } = authClient.useSession();
  const [qr, setQr] = useState<Qr | null>(null), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [imageReady, setImageReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = `/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}/qr`;
  useEffect(() => {
    if (!session?.user?.id || !session.user.emailVerified) return;
    const controller = new AbortController();
    fetch(api, { cache: "no-store", signal: controller.signal }).then(async response => { if (!response.ok) throw new Error("This outlet is unavailable to your account."); const data = await response.json(); setQr(data.qr); }).catch(() => { if (!controller.signal.aborted) setError("Couldn’t load QR controls. Check your access and try again."); });
    return () => controller.abort();
  }, [api, session?.user?.id, session?.user?.emailVerified]);
  useEffect(() => {
    if (!qr?.token || !canvas.current) return;
    let cancelled = false;
    const url = `${window.location.origin}/q/${qr.token}`;
    import("qrcode").then(({ toCanvas }) => toCanvas(canvas.current!, url, { scale: 10, margin: 4, errorCorrectionLevel: "M" })).then(() => { if (!cancelled) setImageReady(true); }).catch(() => { if (!cancelled) setError("Couldn’t render the QR image."); });
    return () => { cancelled = true; };
  }, [qr?.token]);
  useEffect(() => {
    if (!qr?.token || !qr.expiresAt) return;
    const token = qr.token;
    const delay = Math.max(0, new Date(qr.expiresAt).getTime() - Date.now());
    const timer = window.setTimeout(() => {
      setQr(previous => previous?.token === token ? { ...previous, token: null, expiresAt: null, canGenerate: false } : previous);
      setMessage("This QR code has expired. Refresh this page during working hours to create another.");
    }, Math.min(delay, 2147483647));
    return () => window.clearTimeout(timer);
  }, [qr?.token, qr?.expiresAt]);
  async function mutate(method: "POST" | "DELETE") {
    if (method === "DELETE" && !window.confirm("Cancel this code? Anyone with it will no longer be able to use it.")) return;
    if (method === "POST" && qr?.token && !window.confirm("Create a new code? The current code will stop working.")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(api, { method }); const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Please try again.");
      setImageReady(false);
      setQr(previous => previous ? { ...previous, token: method === "POST" ? data.qr.token : null, expiresAt: method === "POST" ? data.qr.expiresAt : null } : previous);
      setMessage(method === "POST" ? "QR code created. Any previous code is no longer valid." : "QR code cancelled.");
    } catch (e) { setError(e instanceof Error ? e.message : "Please try again."); } finally { setBusy(false); }
  }
  async function share() {
    if (!qr?.token) return;
    const url = `${window.location.origin}/q/${qr.token}`;
    try { if (navigator.share) await navigator.share({ title: `${qr.name} queue`, url }); else { await navigator.clipboard.writeText(url); setMessage("Link copied to clipboard."); } } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setError("Couldn’t share the link. Copy it from the address below."); }
  }
  function download() { if (!canvas.current) return; const link = document.createElement("a"); link.href = canvas.current.toDataURL("image/png"); link.download = "outlet-queue-qr.png"; link.click(); }
  if (isPending) return <p role="status">Checking your account…</p>;
  if (sessionError) return <section className="owner-state" role="alert"><h1>Couldn’t check your account</h1><p>Refresh and try again.</p></section>;
  if (!session) return <section className="owner-state"><h1>Sign in to manage this QR code</h1><Link className="business-primary" href="/business/sign-in">Sign in</Link></section>;
  if (!session.user.emailVerified) return <section className="owner-state"><h1>Verify your email</h1><Link href="/business/verify-email">Verify email</Link></section>;
  return <><Link className="owner-back" href="/business">← Your businesses and assigned outlets</Link><section className="outlet-qr-manager"><div className="outlet-section-kicker">CUSTOMER ACCESS</div><h1>Outlet QR code</h1><p>{qr?.name ?? "Your outlet"} · A code for the current opening period.</p><p>Customers can scan the code to view the outlet and join its queue. Creating another code immediately cancels the previous one.</p>{error && <p role="alert" className="outlet-qr-alert">{error}</p>}{message && <p role="status">{message}</p>}{!qr && !error && <p role="status">Loading QR controls…</p>}{qr && <>{!qr.canGenerate && <p role="status">A code can be created during configured opening hours when the business and outlet are approved and active. Check your hours if this seems wrong.</p>}{qr.token && <div className="outlet-qr-preview"><canvas ref={canvas} role="img" aria-label={`QR code for ${qr.name}`} /><p>Expires {qr.expiresAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: qr.timezone }).format(new Date(qr.expiresAt)) : "at closing"} ({qr.timezone})</p><label>Shareable link<input readOnly value={typeof window === "undefined" ? "" : `${window.location.origin}/q/${qr.token}`} onFocus={event => event.currentTarget.select()} /></label></div>}<div className="outlet-qr-actions"><button className="business-primary" type="button" disabled={busy || !qr.canGenerate} onClick={() => void mutate("POST")}>{busy ? "Working…" : qr.token ? "Create new code" : "Create code"}</button>{qr.token && <><button className="business-secondary" disabled={!imageReady} type="button" onClick={download}>Download PNG</button><button className="business-secondary" type="button" onClick={() => void share()}>Share link</button><button className="business-secondary" disabled={busy} type="button" onClick={() => void mutate("DELETE")}>Cancel code</button></>}</div><p className="outlet-qr-note">Only outlet owners and assigned staff or managers can manage this code. The link stops working at closing, when cancelled, or at its displayed expiry. Continuously open schedules have a limited code lifetime.</p>{typeof window !== "undefined" && ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) && <p className="outlet-qr-alert">This site is running on localhost. Other devices cannot open this link; use a reachable deployment address when sharing.</p>}</>}</section></>;
}
