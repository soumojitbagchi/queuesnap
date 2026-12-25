"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import Link from "next/link";

type Service = { id: string; name: string };
type Staff = { id: string; name: string };
type Ticket = { id: string; number: number; status: string; service: string };
type Queue = { accepting: boolean; staff: Staff[] };

export function QueueJoin({ outletId, services }: { outletId: string; services: Service[] }) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ticketsError, setTicketsError] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef("");
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    controller.current?.abort(); const request = new AbortController(); controller.current = request;
    try {
      const read = async (url: string) => {
        const response = await fetch(url, { cache: "no-store", signal: request.signal });
        if (!response.ok) throw new Error();
        return response.json();
      };
      const [status, mine] = await Promise.allSettled([
        read(`/api/outlets/${encodeURIComponent(outletId)}/queue`),
        read(`/api/outlets/${encodeURIComponent(outletId)}/queue/mine`),
      ]);
      if (!request.signal.aborted) {
        const queue = status.status === "fulfilled" ? status.value?.queue : null;
        setQueue(queue && typeof queue.accepting === "boolean" && Array.isArray(queue.staff) ? queue : null);
        if (mine.status === "fulfilled" && Array.isArray(mine.value?.tickets)) { setTickets(mine.value.tickets); setTicketsError(""); }
        else setTicketsError("Your tickets could not be loaded. Retry before joining again if you already have a ticket.");
        setLoading(false);
      }
    } catch { if (!request.signal.aborted) { setQueue(null); setLoading(false); } }
  }, [outletId]);
  useEffect(() => { const initial = setTimeout(() => void refresh(), 0); const timer = setInterval(() => void refresh(), 15000); return () => { clearTimeout(initial); clearInterval(timer); controller.current?.abort(); }; }, [refresh]);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, data = new FormData(form), key = `xflow-queue-request:${outletId}`;
    let token = requestId.current;
    try { token ||= sessionStorage.getItem(key) ?? ""; } catch { /* Request remains stable until this page closes. */ }
    if (!token) {
      if (!window.crypto?.randomUUID) { setError("A secure browser connection is required to join."); return; }
      token = window.crypto.randomUUID(); requestId.current = token;
      try { sessionStorage.setItem(key, token); } catch { /* Retrying on this page remains safe. */ }
    }
    requestId.current = token;
    setBusy(true); setError(""); setNotice("");
    try {
      const started = await fetch("/api/queue/session", { method: "POST" });
      if (!started.ok) throw new Error();
      const response = await fetch(`/api/outlets/${encodeURIComponent(outletId)}/queue`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: String(data.get("name") ?? ""), phone: String(data.get("phone") ?? ""), serviceId: String(data.get("serviceId") ?? ""), preferredStaffId: String(data.get("staff") ?? "") || null, requestId: token }) });
      const body = await response.json();
      if (!response.ok) {
        if ([400, 409].includes(response.status)) { requestId.current = ""; try { sessionStorage.removeItem(key); } catch {} }
        setError(typeof body.error === "string" ? body.error : "Could not join. Please try again."); return;
      }
      if (typeof body.ticket?.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.ticket.id)) throw new Error("Invalid ticket response");
      requestId.current = ""; try { sessionStorage.removeItem(key); } catch {}
      setNotice("You joined the queue. Keep this browser to return to your ticket."); form.reset(); await refresh();
    } catch { setError("The request could not be confirmed. Retry without changing your details; the same request will be used."); }
    finally { setBusy(false); }
  }
  async function cancel(id: string) {
    if (busy) return; setBusy(true); setError(""); setNotice("");
    try { const response = await fetch(`/api/queue/tickets/${encodeURIComponent(id)}`, { method: "DELETE" }); const data = await response.json(); if (!response.ok) setError(data.error || "Could not cancel your ticket."); else { setNotice("Your ticket was cancelled."); await refresh(); } }
    catch { setError("Could not confirm cancellation. Refresh before trying again."); }
    finally { setBusy(false); }
  }
  return <section className="queue-join" aria-labelledby="join-title"><h2 id="join-title">Join the queue</h2>
    {loading ? <p role="status">Checking queue availability…</p> : !queue ? <div role="status"><p>Queue status is unavailable. Your details will remain here while you retry.</p><button type="button" className="business-secondary" onClick={() => void refresh()}>Retry queue status</button></div> : <p className="queue-availability">{queue.accepting ? "Accepting customers" : "Not accepting customers right now"} · Wait unavailable</p>}
    {tickets.length > 0 && <div className="queue-tickets"><h3>Your active tickets</h3>{tickets.map(ticket => <div className="queue-ticket" key={ticket.id}><strong>Ticket {ticket.number}</strong><Link href={`/customer/ticket/${encodeURIComponent(ticket.id)}`}>View ticket</Link><span>{ticket.service} · {ticket.status.replace(/_/g, " ").toLowerCase()}</span>{ticket.status === "WAITING" && <button type="button" className="business-secondary" disabled={busy} onClick={() => void cancel(ticket.id)}>Cancel ticket</button>}</div>)}</div>}
    {ticketsError && <div role="alert"><p>{ticketsError}</p><button type="button" className="business-secondary" onClick={() => void refresh()}>Retry tickets</button></div>}
    {notice && <p role="status" className="business-success">{notice}</p>}{error && <p role="alert" className="auth-error">{error}</p>}
    {services.length === 0 && !loading && <p>No active services are available for joining.</p>}
    {sessionPending && !loading && <p role="status">Checking your account…</p>}
    {services.length > 0 && !loading && !sessionPending && <form className="owner-outlet-form" onSubmit={join}>
      <label>Your name<input name="name" required maxLength={100} defaultValue={session?.user.name ?? ""} key={`name:${session?.user.id ?? "guest"}`} /></label>
      <label>Phone number<input name="phone" type="tel" required minLength={7} maxLength={32} defaultValue={session?.user.phone ?? ""} key={`phone:${session?.user.id ?? "guest"}`} /></label>
      <label>Service<select name="serviceId" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option value={service.id} key={service.id}>{service.name}</option>)}</select></label>
      {queue && queue.staff.length > 0 && <label>Preferred staff member <span>Optional</span><select name="staff" defaultValue=""><option value="">First available</option>{queue.staff.map(staff => <option value={staff.id} key={staff.id}>{staff.name}</option>)}</select></label>}
      <p className="owner-outlet-hint">Guest tickets are tied to this browser for 30 days. They cannot currently be recovered after browser data is cleared.</p>
      <button type="submit" className="business-primary" disabled={busy || !queue?.accepting}>{busy ? "Joining…" : "Join queue"}</button>
    </form>}
  </section>;
}
