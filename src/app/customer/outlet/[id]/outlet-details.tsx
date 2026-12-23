"use client";

import { LoadingSkeleton } from "@/app/loading-skeleton";
import { useEffect, useState } from "react";
import { QueueJoin } from "./queue-join";

type Service = { id: string; name: string; description: string | null; price: string; durationMinutes: number };
type Hours = { day: number; closed: boolean; opening: string | null; closing: string | null };
type Outlet = { id: string; name: string; business: string; address: string; city: string; state?: string; postalCode?: string; phone?: string; latitude?: number; longitude?: number; sample?: boolean; timezone?: string; hours?: Hours[]; services: Service[] };
type State = { kind: "loading" } | { kind: "unavailable" } | { kind: "error" } | { kind: "ready"; outlet: Outlet };

export function OutletDetails({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/outlets/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal })
      .then(async response => { if (response.status === 404) { setState({ kind: "unavailable" }); return; } if (!response.ok) throw new Error(); const data = await response.json(); if (!data.outlet || !Array.isArray(data.outlet.services)) throw new Error(); setState({ kind: "ready", outlet: data.outlet }); })
      .catch(() => { if (!controller.signal.aborted) setState({ kind: "error" }); });
    return () => controller.abort();
  }, [id, attempt]);
  if (state.kind === "loading") return <LoadingSkeleton variant="details" label="Loading outlet details…" />;
  if (state.kind === "unavailable") return <div className="outlet-message"><h1>Outlet unavailable</h1><p>This outlet could not be found or is not available to view.</p></div>;
  if (state.kind === "error") return <div className="outlet-message" role="alert"><p>We couldn’t load this outlet. Please try again.</p><button type="button" className="business-secondary" onClick={() => { setState({ kind: "loading" }); setAttempt(n => n + 1); }}>Try again</button></div>;
  const { outlet } = state;
  return <><section className="outlet-title"><p>{outlet.business}</p><h1>{outlet.name}</h1><p className="outlet-address">{[outlet.address, outlet.city, outlet.state, outlet.postalCode].filter(Boolean).join(", ")}</p>{outlet.sample && <p className="outlet-sample">Sample only — this is not a real outlet.</p>}{!outlet.sample && outlet.latitude != null && outlet.longitude != null && <a className="outlet-directions" href={`https://www.google.com/maps/dir/?api=1&destination=${outlet.latitude},${outlet.longitude}`} target="_blank" rel="noopener noreferrer">Get directions ↗</a>}</section>
    <div className="outlet-content"><section aria-labelledby="services-title"><div className="outlet-section-title"><div><p>Plan your visit</p><h2 id="services-title">Services</h2></div><span>{outlet.services.length} available</span></div>{outlet.services.length === 0 ? <p>No services are listed yet.</p> : <ul className="outlet-services">{outlet.services.map(service => <li key={service.id}><div><h3>{service.name}</h3>{service.description && <p>{service.description}</p>}<span>{service.durationMinutes} min</span></div><div className="outlet-price"><span>Price</span><strong>{service.price}</strong></div></li>)}</ul>}<p className="outlet-price-note">Prices are listed as provided by the outlet. Currency is not specified yet.</p></section><aside className="outlet-aside">{outlet.sample ? <><h2>Your visit</h2><p>Sample outlets do not accept queue entries.</p></> : <QueueJoin outletId={outlet.id} services={outlet.services} />}{outlet.phone && <p>Contact: <a href={`tel:${outlet.phone}`}>{outlet.phone}</a></p>}{outlet.hours && outlet.hours.length > 0 && <div className="outlet-hours"><h3>Regular hours</h3><p>Times shown in {outlet.timezone || "local time"}. Exceptions may apply.</p><dl>{outlet.hours.map(hours => <div key={hours.day}><dt>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][hours.day]}</dt><dd>{hours.closed ? "Closed" : `${hours.opening?.slice(0, 5)}–${hours.closing?.slice(0, 5)}`}</dd></div>)}</dl></div>}</aside></div></>;
}
