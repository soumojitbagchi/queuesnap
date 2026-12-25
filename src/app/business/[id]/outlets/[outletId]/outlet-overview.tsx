"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { authClient } from "@/lib/auth-client";
import { OutletHours } from "@/app/outlet-hours";
import { StaffRoster } from "@/app/staff-roster";
import { StaffAudit } from "@/app/staff-audit";

type Hours = { day: number; open: string | null; close: string | null; closed: boolean };
type Outlet = { id: string; name: string; businessName: string; status: string; businessStatus: string; businessReview: string | null; outletReview: string | null; customerEligible: boolean; activeServices: number; waitingCount: number; queueOpen: boolean; activeCount: number; maxQueueSize: number | null; hasQueueSettings: boolean; address: string; city: string; state: string; postalCode: string; countryCode: string; latitude: number; longitude: number; phone: string; timezone: string; hours: Hours[] };
type State = { kind: "loading" } | { kind: "error"; key: string } | { kind: "unavailable"; key: string } | { kind: "ready"; key: string; outlet: Outlet; stale: boolean };
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function OutletOverview({ businessId, outletId }: { businessId: string; outletId: string }) {
  const { data: session, isPending, error: sessionError, isRefetching, refetch } = authClient.useSession();
  const userId = session?.user.id, verified = session?.user.emailVerified === true;
  const [state, setState] = useState<State>({ kind: "loading" }), [attempt, setAttempt] = useState(0);
  const key = `${userId}:${businessId}:${outletId}`;
  const businessUrl = `/business/${encodeURIComponent(businessId)}`;
  useEffect(() => {
    if (!userId || !verified) return;
    const currentKey = `${userId}:${businessId}:${outletId}`;
    let controller: AbortController | null = null, disposed = false;
    function load() {
      controller?.abort(); const request = new AbortController(); controller = request;
      let timedOut = false;
      const timeout = setTimeout(() => { timedOut = true; request.abort(); }, 10000);
      fetch(`/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}`, { cache: "no-store", signal: request.signal })
        .then(async response => { if ([401, 403, 404].includes(response.status)) { if (!disposed && !request.signal.aborted) setState({ kind: "unavailable", key: currentKey }); return; } if (!response.ok) throw new Error(); const data = await response.json(); if (!data.outlet || data.outlet.id !== outletId || !Array.isArray(data.outlet.hours)) throw new Error(); if (!disposed && !request.signal.aborted) setState({ kind: "ready", key: currentKey, outlet: data.outlet, stale: false }); })
        .catch(() => { if (!disposed && controller === request && (!request.signal.aborted || timedOut)) setState(previous => previous.kind === "ready" && previous.key === currentKey ? { ...previous, stale: true } : { kind: "error", key: currentKey }); })
        .finally(() => clearTimeout(timeout));
    }
    load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15000);
    const visible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", visible);
    return () => { disposed = true; controller?.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [userId, verified, businessId, outletId, attempt]);
  if (isPending) return <LoadingSkeleton variant="dashboard" label="Checking your account…" />;
  if (sessionError) return <section className="owner-state" role="alert"><h1>Couldn’t check your account</h1><p>Please try again.</p><button className="business-secondary" disabled={isRefetching} onClick={() => void refetch({ query: { disableCookieCache: true } })}>Try again</button></section>;
  if (!session) return <section className="owner-state"><h1>Sign in to continue</h1><p>Use the account that owns this outlet.</p><Link className="business-primary" href="/business/sign-in">Sign in</Link></section>;
  if (!verified) return <section className="owner-state"><h1>Verify your email</h1><p>Verify your account email to view this outlet.</p><Link className="business-primary" href="/business/verify-email">Verify email</Link></section>;
  if (state.kind === "loading" || state.key !== key) return <LoadingSkeleton variant="dashboard" label="Loading outlet overview…" />;
  if (state.kind === "unavailable") return <section className="owner-state"><h1>Outlet unavailable</h1><p>This outlet isn’t available to this account.</p><Link href={businessUrl}>Back to business</Link></section>;
  if (state.kind === "error") return <section className="owner-state" role="alert"><h1>Couldn’t load this outlet</h1><p>Please try again.</p><button className="business-secondary" onClick={() => setAttempt(n => n + 1)}>Try again</button></section>;
  const { outlet: o, stale } = state;
  const businessApproved = o.businessReview === "APPROVED", outletApproved = o.outletReview === "APPROVED";
  const active = o.status === "ACTIVE" && o.businessStatus === "ACTIVE";
  const ready = businessApproved && outletApproved && active && o.customerEligible && o.activeServices > 0 && o.hasQueueSettings;
  const full = o.maxQueueSize !== null && o.activeCount >= o.maxQueueSize;
  const queueStatus = stale ? "Status unavailable" : !o.hasQueueSettings ? "Status unavailable" : !o.queueOpen ? "Not accepting customers" : !ready ? "Not accepting customers" : full ? "Queue full" : "Accepting customers";
  const checks = [
    { label: "Business review", value: o.businessReview, done: businessApproved },
    { label: "Outlet review", value: o.outletReview, done: outletApproved },
    { label: "Active service", value: o.activeServices > 0 ? `${o.activeServices} available` : "Add a service", done: o.activeServices > 0 },
    { label: "Business and outlet", value: active ? "Active" : "Inactive", done: active },
    ...(!o.hasQueueSettings ? [{ label: "Queue settings", value: "Unavailable", done: false }] : []),
    ...(!o.customerEligible ? [{ label: "Customer discovery", value: "Sample outlet excluded", done: false }] : []),
  ];
  return <><Link className="owner-back" href={businessUrl}>← Back to {o.businessName}</Link>
    <header className="outlet-overview-header"><p>YOUR OUTLET <span> / </span> OVERVIEW</p><h1>{o.name}</h1><p className="outlet-overview-subtitle">{o.businessName} · {o.city}</p></header>
    <p><Link className="business-secondary" href={`${businessUrl}/outlets/${outletId}/qr`}>Manage outlet QR code</Link></p>
    <OutletHours businessId={businessId} outletId={outletId} />
    <StaffRoster businessId={businessId} outletId={outletId} />
    <StaffAudit businessId={businessId} outletId={outletId} timezone={o.timezone} />
    <div className="outlet-overview-grid"><section className="outlet-summary" aria-labelledby="outlet-summary-title"><div className="outlet-section-kicker">THE DETAILS</div><h2 id="outlet-summary-title">Store summary</h2><p className="outlet-summary-intro">The details customers use to find and contact your outlet.</p><dl className="outlet-summary-list"><div><dt>Address</dt><dd>{[o.address, o.city, o.state, o.postalCode, o.countryCode].filter(Boolean).join(", ")}</dd></div><div><dt>Contact number</dt><dd><a href={`tel:${o.phone}`}>{o.phone}</a></dd></div><div><dt>Map location</dt><dd><span>{o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}</span><a href={`https://www.google.com/maps/search/?api=1&query=${o.latitude},${o.longitude}`} target="_blank" rel="noopener noreferrer">View on map ↗</a></dd></div><div><dt>Time zone</dt><dd>{o.timezone}</dd></div></dl><div className="outlet-summary-hours"><h3>Regular hours</h3>{o.hours.length ? <><p>Times shown in {o.timezone}; exceptions may apply.</p><dl>{o.hours.map(hour => <div key={hour.day}><dt>{days[hour.day] ?? `Day ${hour.day}`}</dt><dd>{hour.closed ? "Closed" : `${hour.open?.slice(0, 5)}–${hour.close?.slice(0, 5)}`}</dd></div>)}</dl></> : <p>Regular hours haven’t been added yet.</p>}</div></section>
      <aside className="outlet-overview-side"><section className="outlet-queue-status" aria-labelledby="queue-status-title"><div className="outlet-section-kicker">LIVE QUEUE</div><h2 id="queue-status-title">Queue status</h2><p className="outlet-status-value" role="status"><span className={queueStatus === "Accepting customers" ? "status-dot is-open" : "status-dot"} aria-hidden="true" />{queueStatus}</p>{stale ? <p>Couldn’t refresh the queue. Please try again.</p> : <p><strong>{o.waitingCount}</strong> {o.waitingCount === 1 ? "person" : "people"} waiting</p>}<p className="outlet-status-note">Updates approximately every 15 seconds while this page is visible.</p>{stale && <button className="business-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button>}</section>
      <section className="outlet-checklist" aria-labelledby="setup-title"><div className="outlet-section-kicker">GETTING READY</div><h2 id="setup-title">Setup checklist</h2><p>Requirements for opening your queue.</p>{stale ? <p role="status">Checklist unavailable until the connection is restored.</p> : <ul>{checks.map(check => <li key={check.label}><span className={check.done ? "check-indicator is-done" : "check-indicator"} aria-hidden="true">{check.done ? "✓" : "·"}</span><div><strong>{check.label}</strong><span>{(check.value ?? "Unavailable").replace(/_/g, " ").toLowerCase()}</span></div></li>)}</ul>}{!stale && <p className="outlet-checklist-note">{ready ? "Your outlet meets the requirements to open its queue." : "Complete the outstanding items from your business dashboard."}</p>}</section></aside></div>
  </>;
}
