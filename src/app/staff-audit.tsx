"use client";

import { useState } from "react";

type Event = { id: string; actor: string; action: string; targetLabel: string; createdAt: string };

export function StaffAudit({ businessId, outletId, timezone }: { businessId: string; outletId: string; timezone: string }) {
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}/audit`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.audit)) throw new Error();
      setEvents(result.audit);
    } catch { setError("Activity history could not be loaded. Please retry."); }
    finally { setBusy(false); }
  }
  return <details className="outlet-hours-editor" onToggle={event => { if (event.currentTarget.open && !events && !busy) void load(); }}>
    <summary>Outlet activity</summary><p>The latest 100 staff and queue actions, shown in {timezone}.</p>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {busy && <p role="status">Loading activity…</p>}
    {events && (events.length ? <ol>{events.map(event => <li key={event.id}><strong>{event.action.replace(/_/g, " ").toLowerCase()}</strong> · {event.targetLabel} · {event.actor} · <time dateTime={event.createdAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(event.createdAt))}</time></li>)}</ol> : <p>No activity has been recorded for this outlet.</p>)}
    <button type="button" className="business-secondary" disabled={busy} onClick={() => void load()}>{error ? "Retry" : "Refresh activity"}</button>
  </details>;
}
