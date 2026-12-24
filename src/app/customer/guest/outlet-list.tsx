"use client";

import { useEffect, useRef, useState } from "react";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import Link from "next/link";
import { distanceKm } from "@/lib/distance";
import { OutletMap } from "./outlet-map";
import { PlaceSearch } from "./place-search";

type Outlet = { id: string; name: string; business: string; address: string; city: string; latitude: number; longitude: number; sample?: boolean; services?: string[]; queueAccepting?: boolean | null };
type Result = { state: "loading" } | { state: "error"; key: string } | { state: "ready"; key: string; outlets: Outlet[]; hasMore: boolean };
type Position = { latitude: number; longitude: number; label: string };
type Radius = "all" | "5" | "10" | "25";

export function OutletList() {
  const [result, setResult] = useState<Result>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState<Position | null>(null);
  const [radius, setRadius] = useState<Radius>("all");
  const [locationText, setLocationText] = useState("");
  const [pendingService, setPendingService] = useState("");
  const [service, setService] = useState("");
  const [page, setPage] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const locationRequest = useRef(0);
  useEffect(() => () => { locationRequest.current++; }, []);
  const params = new URLSearchParams();
  if (service) params.set("q", service);
  if (locationText) params.set("location", locationText);
  if (position) { params.set("lat", String(position.latitude)); params.set("lng", String(position.longitude)); if (radius !== "all") params.set("radius", radius); }
  if (page) params.set("offset", String(page * 50));
  const query = params.toString();
  useEffect(() => {
    let controller: AbortController | null = null;
    let disposed = false;
    function load() {
      controller?.abort();
      const request = new AbortController(); controller = request;
      let timedOut = false;
      const timeout = setTimeout(() => { timedOut = true; request.abort(); }, 10000);
      fetch(`/api/outlets?${query}`, { signal: request.signal, cache: "no-store" })
        .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
        .then(data => { if (!Array.isArray(data.outlets)) throw new Error(); if (!request.signal.aborted) setResult({ state: "ready", key: query, outlets: data.outlets, hasMore: data.hasMore === true }); })
        .catch(() => { if (!disposed && controller === request && (!request.signal.aborted || timedOut)) setResult(previous => previous.state === "ready" && previous.key === query ? { ...previous, outlets: previous.outlets.map(outlet => ({ ...outlet, queueAccepting: null })) } : { state: "error", key: query }); })
        .finally(() => clearTimeout(timeout));
    }
    const onVisibility = () => { if (document.visibilityState === "visible") load(); };
    load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { disposed = true; controller?.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [attempt, query]);
  function findNearby() {
    setLocationError("");
    if (!window.isSecureContext) { setLocationError("Location needs HTTPS or localhost. Open this page on localhost or use an HTTPS address."); return; }
    if (!navigator.geolocation) { setLocationError("Location is unavailable in this browser. You can still browse the list."); return; }
    const request = ++locationRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { if (locationRequest.current !== request) return; setPosition({ latitude: coords.latitude, longitude: coords.longitude, label: "Your current location" }); setLocationText(""); if (pendingService) { setService(pendingService); setPendingService(""); } if ((pendingService || service) && radius === "all") setRadius("10"); setPage(0); setSelected(null); setLocating(false); },
      error => { if (locationRequest.current !== request) return; setLocationError(error.code === 1 ? "Location permission was denied. Allow location for this site in your browser settings, then try again." : error.code === 3 ? "Finding your location timed out. Try again or move to an area with a stronger signal." : "Your device couldn’t determine its location. Check location services and try again."); setLocating(false); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }
  const current = result.state === "loading" || result.key !== query ? { state: "loading" as const } : result;
  const controls = <div className="discovery-tools"><PlaceSearch onChoosePlace={place => { locationRequest.current++; setLocating(false); setSelected(null); setLocationError(""); setPage(0); setPosition({ latitude: place.latitude, longitude: place.longitude, label: place.label }); setLocationText(""); setService(pendingService); setRadius("10"); setPendingService(""); }} onSearchText={text => { locationRequest.current++; setLocating(false); setPosition(null); setRadius("all"); setPage(0); setSelected(null); setLocationError(""); setLocationText(text); setService(pendingService); setPendingService(""); }} onChooseService={text => { locationRequest.current++; setLocating(false); setPage(0); setSelected(null); if (!position && !locationText) { setService(""); setPendingService(text); return; } if (position) { setLocationText(""); setRadius("10"); } setPendingService(""); setService(text); }} /><div className="discovery-location"><button type="button" className="business-secondary" onClick={findNearby} disabled={locating}>{locating ? "Getting location…" : position ? "Use current location" : "Use my location"}</button>{(position || locationText) && <button type="button" className="discovery-clear" onClick={() => { locationRequest.current++; setLocating(false); setPosition(null); setLocationText(""); setRadius("all"); setPage(0); setLocationError(""); if (service) { setPendingService(service); setService(""); } }}>Clear location</button>}</div></div>;
  const locationControls = <>{controls}{locationError && <p role="alert">{locationError}</p>}</>;
  if (pendingService) return <>{locationControls}<div className="discovery-empty" role="status"><h3>Choose a location for “{pendingService}”</h3><p>Search for a city or address above, or use your current location to find nearby services.</p><button type="button" className="business-secondary" onClick={() => { locationRequest.current++; setLocating(false); setLocationError(""); setPendingService(""); }}>Cancel service search</button></div></>;

  if (current.state === "loading") return <>{locationControls}<LoadingSkeleton variant="discovery" label="Finding outlets…" /></>;
  if (current.state === "error") return <>{locationControls}<div role="alert"><p>We couldn’t load outlets. Please try again.</p><button className="business-secondary" onClick={() => { setResult({ state: "loading" }); setAttempt(n => n + 1); }}>Try again</button></div></>;
  const ranked = current.outlets.map(outlet => ({ outlet, distance: position ? distanceKm(position, outlet) : null }));
  if (position) ranked.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  const visible = ranked.filter(item => !position || radius === "all" || (item.distance !== null && item.distance <= Number(radius)));
  const outlets = visible.map(item => item.outlet);
  return <>
    {locationControls}
    <div className="discovery-context"><div><span className="discovery-context-label">{position ? "Showing places near" : locationText ? "Matching outlet addresses" : "Explore outlets"}</span><strong>{position ? position.label : locationText || "Choose a location to see what’s nearby"}</strong><p>{position ? "Distances are straight-line estimates, not travel distances." : locationText ? "Address matches do not include a distance." : "Search for a place or use your current location."}</p></div>{position && <label className="discovery-radius">Distance<select value={radius} onChange={event => { setRadius(event.target.value as Radius); setPage(0); setSelected(null); }}>{!service && <option value="all">Any distance</option>}<option value="5">Within 5 km</option><option value="10">Within 10 km</option><option value="25">Within 25 km</option></select></label>}</div>
    <div className="discovery-results-heading"><div><h3>{service ? `Results for ${service}` : position ? "Places near this location" : "Explore places"}</h3><p>{visible.length} {visible.length === 1 ? "outlet" : "outlets"} shown{position ? ", closest first" : ""}</p></div></div>
    <div className="discovery-results"><div className="discovery-results-list">{!visible.length ? <div className="discovery-empty"><h4>No outlets found here</h4><p>{(service || locationText || position) ? "Try another service or location, or choose a wider distance." : "No approved outlets are available yet. Please check back later."}</p>{position && (service ? radius !== "25" : radius !== "all") && <button type="button" className="business-secondary" onClick={() => { setRadius(service ? "25" : "all"); setPage(0); }}>{service ? "Expand to 25 km" : "Show all outlets"}</button>}</div> : <ul className="discovery-list">{visible.map(({ outlet, distance }) => <li key={outlet.id} className={selected === outlet.id ? "is-selected" : undefined}><div className="discovery-card-art" aria-hidden="true"><svg viewBox="0 0 72 72" fill="none"><path d="M13 30h46v29H13z" stroke="currentColor" strokeWidth="2"/><path d="M10 29 15 14h42l5 15c0 5-7 7-10 2-3 5-8 5-11 0-3 5-8 5-11 0-3 5-8 5-11 0-3 5-9 3-9-2Z" fill="currentColor" opacity=".18"/><path d="M10 29 15 14h42l5 15c0 5-7 7-10 2-3 5-8 5-11 0-3 5-8 5-11 0-3 5-8 5-11 0-3 5-9 3-9-2ZM23 59V43h13v16m7-16h9v8h-9z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg></div><div className="discovery-card-body"><div className="discovery-card-top"><span className="discovery-business">{outlet.business}</span>{distance !== null && <span className="discovery-distance">{distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`}</span>}</div><h4><Link href={`/customer/outlet/${encodeURIComponent(outlet.id)}`}>{outlet.name}</Link></h4><p className="discovery-card-address">{outlet.address}, {outlet.city}</p>{outlet.services?.length ? <p className="discovery-card-services">{outlet.services.join(" · ")}</p> : null}<p className="discovery-card-queue"><span className={outlet.queueAccepting === true ? "queue-pill is-accepting" : "queue-pill"}>{outlet.queueAccepting === true ? "Accepting customers" : outlet.queueAccepting === false ? "Not accepting customers" : "Queue status unavailable"}</span><span>Wait unavailable</span></p>{outlet.sample && <p className="discovery-sample">Sample only — not a real outlet</p>}<div className="discovery-card-actions"><Link href={`/customer/outlet/${encodeURIComponent(outlet.id)}`}>View services</Link><button type="button" onClick={() => setSelected(outlet.id)} aria-pressed={selected === outlet.id}>Show on map</button></div></div></li>)}</ul>}{(page > 0 || current.hasMore) && <nav className="discovery-pages" aria-label="Outlet results pages"><button type="button" className="business-secondary" disabled={page === 0} onClick={() => { setPage(n => n - 1); setSelected(null); }}>Previous</button><span>Page {page + 1}</span><button type="button" className="business-secondary" disabled={!current.hasMore} onClick={() => { setPage(n => n + 1); setSelected(null); }}>Next</button></nav>}</div><div className="discovery-map-column"><div className="discovery-map-heading"><h3>Explore the map</h3><p>Select an outlet to locate it</p></div><OutletMap outlets={outlets} selected={selected} onSelect={setSelected} position={position} fitResults={Boolean(locationText)} /><p className="discovery-map-note">The map shows outlets on this page. Selected coordinates are sent to XFlow for nearby search; map requests may reveal the area you view to the map provider.</p></div></div>
  </>;
}
