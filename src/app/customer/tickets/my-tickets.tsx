"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Ticket = { id: string; number: number; status: string; service: string; outlet: string };
export function MyTickets() {
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; tickets: Ticket[] }>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  useEffect(() => { const controller = new AbortController(); fetch("/api/queue/tickets", { cache: "no-store", signal: controller.signal }).then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (!Array.isArray(data.tickets)) throw new Error(); if (!controller.signal.aborted) setState({ kind: "ready", tickets: data.tickets }); }).catch(() => { if (!controller.signal.aborted) setState({ kind: "error" }); }); return () => controller.abort(); }, [retry]);
  if (state.kind === "loading") return <p role="status">Loading your tickets…</p>;
  if (state.kind === "error") return <div role="alert"><p>Could not load your tickets.</p><button className="business-secondary" onClick={() => { setState({ kind: "loading" }); setRetry(n => n + 1); }}>Try again</button></div>;
  return state.tickets.length ? <ul className="customer-ticket-list">{state.tickets.map(ticket => <li key={ticket.id}><strong>{ticket.outlet} · Ticket {ticket.number}</strong><span>{ticket.service} · {ticket.status.replace(/_/g, " ").toLowerCase()}</span><Link href={`/customer/ticket/${encodeURIComponent(ticket.id)}`}>View ticket</Link></li>)}</ul> : <p>No active tickets were found for this account or browser. Guest tickets are available only in the browser used to join.</p>;
}
