"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { parsePlaces, type Place } from "@/lib/place-search";

type Position = { latitude: number; longitude: number };
type Props = { address: string; value: Position | null; autoSuggest: boolean; onChange: (position: Position, source: "manual" | "suggested") => void };
const styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL || (process.env.NODE_ENV === "development" ? "https://demotiles.maplibre.org/style.json" : "");
const geocoder = process.env.NEXT_PUBLIC_GEOCODER_URL || (process.env.NODE_ENV === "development" ? "https://photon.komoot.io/api/" : "");

export function OutletLocationPicker({ address, value, autoSuggest, onChange }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const callback = useRef(onChange);
  const requestRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState("");
  const [searching, setSearching] = useState(false);
  useEffect(() => { callback.current = onChange; }, [onChange]);

  function cancelLookup() {
    if (timerRef.current) clearTimeout(timerRef.current);
    requestRef.current?.abort();
    setSearching(false);
  }
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); requestRef.current?.abort(); }, []);
  useEffect(() => {
    if (!styleUrl || !container.current) return;
    let disposed = false;
    void import("maplibre-gl").then(({ Map, NavigationControl, setWorkerUrl, getVersion }) => {
      if (disposed || !container.current) return;
      try {
        setWorkerUrl(`/vendor/maplibre-gl/${getVersion()}/maplibre-gl-worker.mjs`);
        const map = new Map({ container: container.current, style: styleUrl, center: [88.3639, 22.5726], zoom: 10 });
        mapRef.current = map;
        map.addControl(new NavigationControl({ showCompass: false }), "top-right");
        map.on("load", () => { if (!disposed) setReady(true); });
        map.on("click", event => {
          const point = event.lngLat.wrap();
          if (timerRef.current) clearTimeout(timerRef.current);
          requestRef.current?.abort();
          setSearching(false); setResults([]); setStatus("Pin placed. Check the position before confirming.");
          callback.current({ latitude: point.lat, longitude: point.lng }, "manual");
        });
        map.on("error", () => { if (!disposed && !map.isStyleLoaded()) setError("The map could not load. You can enter coordinates manually."); });
      } catch { if (!disposed) setError("The map is unavailable. You can enter coordinates manually."); }
    }).catch(() => { if (!disposed) setError("The map could not load. You can enter coordinates manually."); });
    return () => { disposed = true; markerRef.current?.remove(); markerRef.current = null; mapRef.current?.remove(); mapRef.current = null; };
  }, []);
  const latitude = value?.latitude, longitude = value?.longitude;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || latitude == null || longitude == null) return;
    let disposed = false;
    void import("maplibre-gl").then(({ Marker }) => {
      if (disposed) return;
      if (!markerRef.current) {
        const marker = new Marker({ color: "#17645e", draggable: true }).setLngLat([longitude, latitude]).addTo(map);
        marker.on("dragend", () => {
          const point = marker.getLngLat().wrap();
          if (timerRef.current) clearTimeout(timerRef.current);
          requestRef.current?.abort();
          setSearching(false); setResults([]); setStatus("Pin moved. Check the position before confirming.");
          callback.current({ latitude: point.lat, longitude: point.lng }, "manual");
        });
        markerRef.current = marker;
      } else markerRef.current.setLngLat([longitude, latitude]);
      map.easeTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 14), duration: 400 });
    });
    return () => { disposed = true; };
  }, [ready, latitude, longitude]);

  async function lookup(text: string, automatic: boolean) {
    if (!geocoder) { setStatus("Place search is not configured. Use the map, current location or coordinates."); return; }
    requestRef.current?.abort();
    const controller = new AbortController(); requestRef.current = controller;
    setSearching(true);
    try {
      const url = new URL(geocoder); url.searchParams.set("q", text); url.searchParams.set("limit", "5");
      const response = await fetch(url, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error();
      const places = parsePlaces(await response.json());
      if (controller.signal.aborted) return;
      if (automatic && places.length) {
        callback.current({ latitude: places[0].latitude, longitude: places[0].longitude }, "suggested");
        setStatus(`Suggested location: ${places[0].label}. Check the pin before confirming.`);
      } else {
        setResults(places);
        setStatus(places.length ? "Select a result to position the pin." : "No location found. Try a more specific address or place the pin manually.");
      }
    } catch { if (!controller.signal.aborted) setStatus("Location search is unavailable. Place the pin or enter coordinates manually."); }
    finally { if (requestRef.current === controller) setSearching(false); }
  }
  useEffect(() => {
    if (!autoSuggest || !address || address.length < 6 || !geocoder) return;
    const text = address;
    timerRef.current = setTimeout(() => { void lookup(text, true); }, 1800);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); requestRef.current?.abort(); };
  }, [address, autoSuggest]);
  function useCurrentLocation() {
    cancelLookup(); setResults([]);
    if (!window.isSecureContext) { setStatus("Current location requires HTTPS or localhost."); return; }
    if (!navigator.geolocation) { setStatus("Current location is unavailable in this browser."); return; }
    setStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(({ coords }) => { callback.current({ latitude: coords.latitude, longitude: coords.longitude }, "manual"); setStatus("Current location found. Move the pin to the outlet entrance and confirm."); }, e => setStatus(e.code === 1 ? "Location permission denied. Enable it in your browser or place the pin manually." : "Could not determine your location. Try again or place the pin manually."), { timeout: 10000, maximumAge: 60000 });
  }
  return <section className="owner-location-picker" aria-label="Choose outlet location">
    <div className="owner-location-heading"><div><h4>Choose the outlet location</h4><p>The address is sent to the location search provider to suggest a pin. Check it before saving.</p></div><button type="button" className="business-secondary" onClick={useCurrentLocation}>Use current location</button></div>
    <div className="owner-location-search"><label>Search for a place<input type="search" value={query} maxLength={160} onChange={event => setQuery(event.target.value)} placeholder="Search city, street or landmark" /></label><button type="button" className="business-secondary" disabled={searching || query.trim().length < 3} onClick={() => { cancelLookup(); setResults([]); void lookup(query.trim(), false); }}>{searching ? "Searching…" : "Search"}</button></div>
    {results.length > 0 && <ul className="owner-location-results">{results.map(place => <li key={place.id}><button type="button" onClick={() => { cancelLookup(); callback.current({ latitude: place.latitude, longitude: place.longitude }, "manual"); setResults([]); setStatus(`${place.label} selected. Check the pin before confirming.`); }}>{place.label}</button></li>)}</ul>}
    {status && <p role="status" className="owner-location-status">{status}</p>}
    {styleUrl ? <div className="owner-location-map-wrap"><div ref={container} className="owner-location-map" aria-label="Outlet location map. Click to place a pin; the pin can be moved with arrow keys." />{error && <p role="alert" className="outlet-map-overlay">{error}</p>}{!ready && !error && <p role="status" className="outlet-map-overlay">Loading map…</p>}</div> : <p>The map is not configured. Enter coordinates manually.</p>}
    <p>Click the map to place a pin, drag it to adjust, or enter coordinates below.</p>
  </section>;
}
