"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { ServiceSetup } from "./service-setup";
import { VerificationForm } from "./verification-form";
import { OwnerQueue } from "./owner-queue";
import { OutletLocationPicker } from "./outlet-location-picker";
import { normalizeOutletTimezone } from "@/lib/outlet-request";

type Outlet = { id: string; name: string; city: string; status: string; verificationStatus: string | null };
type List = { kind: "loading" } | { kind: "error" } | { kind: "ready"; outlets: Outlet[] };

export function OutletSetup({ businessId, canCreate }: { businessId: string; canCreate: boolean }) {
  const [list, setList] = useState<List>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [open, setOpen] = useState(false);
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postcode, setPostcode] = useState("");
  const [country, setCountry] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [manualLocation, setManualLocation] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/businesses/${businessId}/outlets`, { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (!Array.isArray(data.outlets)) throw new Error(); setList({ kind: "ready", outlets: data.outlets }); })
      .catch(() => { if (!controller.signal.aborted) setList({ kind: "error" }); });
    return () => controller.abort();
  }, [businessId, reload]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    if (!latitude || !longitude || !confirmed) { setError("Select and confirm the outlet location."); return; }
    const timezone = normalizeOutletTimezone(text("timezone"));
    if (!timezone) { setError("Enter a valid timezone, such as Asia/Kolkata."); form.querySelector<HTMLInputElement>('[name="timezone"]')?.focus(); return; }
    const payload = { name: text("name"), address: text("address"), city: text("city"), state: text("state"), postalCode: text("postalCode"), countryCode: text("countryCode").toUpperCase(), timezone, phone: text("phone"), latitude: Number(latitude), longitude: Number(longitude) };
    setPending(true); setError(""); setSuccess(false);
    try {
      const response = await fetch(`/api/businesses/${businessId}/outlets`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) { setError(response.status === 400 ? "Check your details, coordinates and timezone, then try again." : response.status === 403 ? "You cannot add an outlet to this business right now. Check your account and review status." : "Could not add the outlet. Please try again."); return; }
      form.reset(); setStreet(""); setCity(""); setRegion(""); setPostcode(""); setCountry(""); setLatitude(""); setLongitude(""); setConfirmed(false); setManualLocation(false); setSuccess(true); setList({ kind: "loading" }); setReload(current => current + 1);
    } catch { setError("Could not connect. Please try again."); }
    finally { setPending(false); }
  }

  return <div className="outlet-setup">
    <h3>Outlets</h3>
    {list.kind === "loading" && <LoadingSkeleton variant="list" label="Loading outlets…" />}
    {list.kind === "error" && <div role="alert"><p>Could not load outlets.</p><button type="button" className="business-secondary" onClick={() => { setList({ kind: "loading" }); setReload(n => n + 1); }}>Try again</button></div>}
    {list.kind === "ready" && (list.outlets.length ? <ul className="owner-outlet-list">{list.outlets.map(outlet => <li key={outlet.id}><strong>{outlet.name}</strong><span>{outlet.city} · Review: {outlet.verificationStatus?.replace(/_/g, " ").toLowerCase() ?? "unavailable"}</span><Link className="business-dashboard-link" href={`/business/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outlet.id)}`}>Open outlet overview →</Link><VerificationForm businessId={businessId} outletId={outlet.id} /><ServiceSetup businessId={businessId} outletId={outlet.id} canCreate={canCreate && outlet.status === "ACTIVE" && ["PENDING", "UNDER_REVIEW", "APPROVED"].includes(outlet.verificationStatus ?? "")} /><OwnerQueue businessId={businessId} outletId={outlet.id} /><section aria-label={`Store photos for ${outlet.name}`}><h4>Store photos</h4><p>Photo uploads are not available yet.</p></section></li>)}</ul> : <p>No outlets added yet.</p>)}
    {canCreate ? <details className="outlet-create" onToggle={event => setOpen(event.currentTarget.open)}><summary>Add an outlet</summary><p>Add your outlet details. Customers can see it after the required reviews are approved.</p><form className="owner-outlet-form" onSubmit={submit}>
      <label>Outlet name<input name="name" required maxLength={150} /></label>
      <label>Street address<input name="address" required maxLength={500} value={street} onChange={event => { setStreet(event.target.value); setManualLocation(false); setConfirmed(false); }} /></label>
      <div className="owner-outlet-grid"><label>City<input name="city" required maxLength={100} value={city} onChange={event => { setCity(event.target.value); setManualLocation(false); setConfirmed(false); }} /></label><label>State or region<input name="state" required maxLength={100} value={region} onChange={event => { setRegion(event.target.value); setManualLocation(false); setConfirmed(false); }} /></label><label>Postal code<input name="postalCode" required maxLength={20} value={postcode} onChange={event => { setPostcode(event.target.value); setManualLocation(false); setConfirmed(false); }} /></label><label>Country code<input name="countryCode" required minLength={2} maxLength={2} placeholder="IN" value={country} onChange={event => { setCountry(event.target.value); setManualLocation(false); setConfirmed(false); }} /></label><label>Timezone<input name="timezone" required maxLength={100} placeholder="Asia/Kolkata" aria-describedby="outlet-timezone-hint" /><small id="outlet-timezone-hint">For India, use Asia/Kolkata (or enter Kolkata).</small></label><label>Outlet phone<input name="phone" type="tel" required maxLength={20} /></label></div>
      {open && <OutletLocationPicker autoSuggest={!manualLocation} address={street.trim() && city.trim() ? [street, city, region, postcode, country].map(value => value.trim()).filter(Boolean).join(", ") : ""} value={latitude !== "" && longitude !== "" && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180 ? { latitude: Number(latitude), longitude: Number(longitude) } : null} onChange={(point, source) => { setLatitude(point.latitude.toFixed(6)); setLongitude(point.longitude.toFixed(6)); setManualLocation(source === "manual"); setConfirmed(false); }} />}
      <div className="owner-outlet-grid"><label>Latitude<input name="latitude" type="number" required min="-90" max="90" step="any" value={latitude} onChange={event => { setLatitude(event.target.value); setManualLocation(true); setConfirmed(false); }} /></label><label>Longitude<input name="longitude" type="number" required min="-180" max="180" step="any" value={longitude} onChange={event => { setLongitude(event.target.value); setManualLocation(true); setConfirmed(false); }} /></label></div>
      <label className="owner-location-confirm"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I have checked that the pin marks the outlet location.</label>
      <button type="submit" className="business-primary" disabled={pending}>{pending ? "Adding…" : "Add outlet"}</button>{error && <p role="alert" className="auth-error">{error}</p>}{success && <p role="status" className="business-success">Outlet added. Open outlet verification to submit its details for review.</p>}
    </form></details> : <p>Outlet setup is unavailable for this business’s current status.</p>}
  </div>;
}
