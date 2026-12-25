"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Ticket = { id: string; number: number; name: string; phone: string; service: string; status: string; preferredStaff: string | null; assignedStaff: string | null };
type Queue = { accepting: boolean; withinHours: boolean; tickets: Ticket[]; staff: { id: string; name: string }[] };
export function OwnerQueue({ businessId, outletId }: { businessId: string; outletId: string }) {
  const [open, setOpen] = useState(false);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [staffId, setStaffId] = useState("");
  const requestVersion = useRef(0);
  const url = `/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}/queue`;
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const version = ++requestVersion.current;
    const current = () => !signal?.aborted && version === requestVersion.current;
    try { const response = await fetch(url, { cache: "no-store", signal }); if (!response.ok) throw new Error(); const data = await response.json(); if (!data.queue || !Array.isArray(data.queue.tickets) || !Array.isArray(data.queue.staff)) throw new Error(); if (current()) { setQueue(data.queue); setError(""); } }
    catch { if (current()) setError("Could not load the queue. Try again."); }
  }, [url]);
  useEffect(() => { if (!open) return; const controller = new AbortController(); const versionRef = requestVersion; void refresh(controller.signal); const timer = setInterval(() => void refresh(controller.signal), 15000); return () => { versionRef.current++; clearInterval(timer); controller.abort(); }; }, [open, refresh]);
  async function action(action: "open" | "close" | "call" | "complete" | "no_show", ticketId?: string) {
    if (busy) return; setBusy(true); setError("");
    try { const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "call" ? { action, staffId: staffId || null } : ticketId ? { action, ticketId } : { action }) }); if (!response.ok) { const data = await response.json(); setError(data.error || "Could not update the queue."); return; } if (action === "call") setStaffId(""); await refresh(); }
    catch { setError("Could not update the queue. Refresh before retrying."); }
    finally { setBusy(false); }
  }
  return <details className="owner-queue" onToggle={event => setOpen(event.currentTarget.open)}><summary>Manage queue</summary>{open && <div>
    {!queue && !error && <p role="status">Loading queue…</p>}{error && <p role="alert" className="auth-error">{error}</p>}
    {queue && <><p>{!queue.accepting ? "New joins paused" : queue.withinHours ? "Intake enabled during operating hours" : "Intake enabled; joins are unavailable outside operating hours"}</p>{queue.staff.length > 0 && <label>Staff calling next <select value={staffId} onChange={event => setStaffId(event.target.value)}><option value="">Select available staff</option>{queue.staff.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}</select></label>}<div className="owner-queue-actions"><button type="button" className="business-secondary" disabled={busy} onClick={() => void action(queue.accepting ? "close" : "open")}>{queue.accepting ? "Pause new joins" : "Open queue"}</button><button type="button" className="business-secondary" disabled={busy || !queue.tickets.some(ticket => ticket.status === "WAITING") || (queue.staff.length > 0 && !staffId)} onClick={() => void action("call")}>Call next</button><button type="button" className="business-secondary" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
    {queue.tickets.length ? <ul className="owner-queue-list">{queue.tickets.map(ticket => <li key={ticket.id}><strong>#{ticket.number} · {ticket.name}</strong><span>{ticket.service} · {ticket.status.replace(/_/g, " ").toLowerCase()}</span><span>{ticket.phone}{ticket.preferredStaff ? ` · Prefers ${ticket.preferredStaff}` : ""}{ticket.assignedStaff ? ` · Assigned ${ticket.assignedStaff}` : ""}</span>{["CALLED", "IN_PROGRESS"].includes(ticket.status) && <div className="owner-queue-actions"><button type="button" className="business-secondary" disabled={busy} onClick={() => void action("complete", ticket.id)}>Complete</button>{ticket.status === "CALLED" && <button type="button" className="business-secondary" disabled={busy} onClick={() => void action("no_show", ticket.id)}>Mark no-show</button>}</div>}</li>)}</ul> : <p>No active tickets.</p>}</>}
  </div>}</details>;
}
