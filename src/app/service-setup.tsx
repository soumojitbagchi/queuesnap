"use client";

import { LoadingSkeleton } from "@/app/loading-skeleton";
import { useEffect, useState, type FormEvent } from "react";

type Service = { id: string; name: string; price: string; durationMinutes: number; isActive: boolean };
type List = { kind: "loading" } | { kind: "error" } | { kind: "ready"; services: Service[] };

export function ServiceSetup({ businessId, outletId, canCreate }: { businessId: string; outletId: string; canCreate: boolean }) {
  const [list, setList] = useState<List>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const url = `/api/businesses/${businessId}/outlets/${outletId}/services`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { cache: "no-store", signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.services)) throw new Error();
      setList({ kind: "ready", services: data.services });
    }).catch(() => { if (!controller.signal.aborted) setList({ kind: "error" }); });
    return () => controller.abort();
  }, [url, reload]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget, data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const duration = text("durationMinutes");
    if (!duration) { setError("Enter the service duration."); return; }
    setPending(true); setError(""); setSuccess(false);
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: text("name"), description: text("description"), price: text("price"), durationMinutes: Number(duration) }) });
      if (!response.ok) { setError(response.status === 400 ? "Check the service details and try again." : response.status === 403 ? "You cannot add services to this outlet right now." : "Could not add the service. Please try again."); return; }
      form.reset(); setSuccess(true); setList({ kind: "loading" }); setReload(n => n + 1);
    } catch { setError("Could not connect. Please try again."); }
    finally { setPending(false); }
  }
  return <details className="service-setup"><summary>Services</summary>
    {list.kind === "loading" && <LoadingSkeleton variant="list" label="Loading services…" />}
    {list.kind === "error" && <div role="alert"><p>Could not load services.</p><button type="button" className="business-secondary" onClick={() => { setList({ kind: "loading" }); setReload(n => n + 1); }}>Try again</button></div>}
    {list.kind === "ready" && (list.services.length ? <ul className="owner-service-list">{list.services.map(service => <li key={service.id}><strong>{service.name}</strong><span>{service.durationMinutes} min · Price {service.price}{!service.isActive && " · Inactive"}</span></li>)}</ul> : <p>No services added yet.</p>)}
    {canCreate && <form className="owner-outlet-form" onSubmit={submit}><label>Service name<input name="name" required maxLength={150} /></label><label>Description <span>Optional</span><input name="description" maxLength={1000} /></label><div className="owner-outlet-grid"><label>Price<input name="price" inputMode="decimal" required pattern="[0-9]{1,10}([.][0-9]{1,2})?" placeholder="300.00" /></label><label>Duration in minutes<input name="durationMinutes" type="number" required min="1" max="1440" step="1" /></label></div><p className="owner-outlet-hint">Currency is not configured yet.</p><button type="submit" className="business-secondary" disabled={pending}>{pending ? "Adding…" : "Add service"}</button>{error && <p role="alert" className="auth-error">{error}</p>}{success && <p role="status" className="business-success">Service added.</p>}</form>}
  </details>;
}
