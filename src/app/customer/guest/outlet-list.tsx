"use client";

import { useEffect, useState } from "react";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import Link from "next/link";
import { distanceKm } from "@/lib/distance";
import { OutletMap } from "./outlet-map";
import { PlaceSearch } from "./place-search";

type Outlet = { id: string; name: string; business: string; address: string; city: string; latitude: number; longitude: number; sample?: boolean };
type Result = { state: "loading" } | { state: "error" } | { state: "ready"; outlets: Outlet[] };
type Position = { latitude: number; longitude: number };

export function OutletList() {
  const [result, setResult] = useState<Result>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/outlets", { signal: controller.signal, cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(data => { if (!Array.isArray(data.outlets)) throw new Error(); setResult({ state: "ready", outlets: data.outlets }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ state: "error" }); });
    return () => controller.abort();
  }, [attempt]);
  function findNearby() {
    setLocationError("");
    if (!window.isSecureContext) { setLocationError("Location needs HTTPS or localhost. Open this page on localhost or use an HTTPS address."); return; }
    if (!navigator.geolocation) { setLocationError("Location is unavailable in this browser. You can still browse the list."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPosition({ latitude: coords.latitude, longitude: coords.longitude }); setLocating(false); },
      error => { setLocationError(error.code === 1 ? "Location permission was denied. Allow location for this site in your browser settings, then try again." : error.code === 3 ? "Finding your location timed out. Try again or move to an area with a stronger signal." : "Your device couldn’t determine its location. Check location services and try again."); setLocating(false); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }
  if (result.state === "loading") return <LoadingSkeleton variant="discovery" label="Finding outlets…" />;
  if (result.state === "error") return <div role="alert"><p>We couldn’t load outlets. Please try again.</p><button className="business-secondary" onClick={() => { setResult({ state: "loading" }); setAttempt(n => n + 1); }}>Try again</button></div>;
  const outlets = position ? [...result.outlets].sort((a, b) => distanceKm(position, a) - distanceKm(position, b)) : result.outlets;
  return <>
    <div className="discovery-tools"><PlaceSearch outlets={result.outlets} onChoosePlace={place => { setSelected(null); setPosition({ latitude: place.latitude, longitude: place.longitude }); }} onChooseOutlet={setSelected} /><div className="discovery-location"><button type="button" className="business-secondary" onClick={findNearby} disabled={locating}>{locating ? "Getting location…" : position ? "Update my location" : "Use my location"}</button>{position && <button type="button" className="business-secondary" onClick={() => { setPosition(null); setLocationError(""); }}>Clear location</button>}</div></div>
    {locationError && <p role="alert">{locationError}</p>}
    {position && <p className="discovery-note">Sorted by straight-line distance among the outlets shown. Map requests may reveal the area you view to the map provider.</p>}
    <div className="discovery-results"><OutletMap outlets={outlets} selected={selected} onSelect={setSelected} position={position} />
    {!outlets.length ? <p>No approved outlets are available yet. Please check back later.</p> : <ul className="discovery-list">{outlets.map(outlet => <li key={outlet.id} className={selected === outlet.id ? "is-selected" : undefined}><span className="discovery-business">{outlet.business}</span><h2><button type="button" className="discovery-select" onClick={() => setSelected(outlet.id)} aria-pressed={selected === outlet.id}>{outlet.name}</button></h2><p>{outlet.address}, {outlet.city}</p>{outlet.sample && <p><strong>Sample only — not a real outlet</strong></p>}{position && <p>{distanceKm(position, outlet).toFixed(1)} km away (straight line)</p>}<Link className="outlet-details-link" href={`/customer/outlet/${encodeURIComponent(outlet.id)}`}>View services</Link>{!outlet.sample && <a href={`https://www.google.com/maps/dir/?api=1&destination=${outlet.latitude},${outlet.longitude}`} target="_blank" rel="noopener noreferrer">Get directions <span aria-hidden="true">↗</span></a>}</li>)}</ul>}</div>
  </>;
}
