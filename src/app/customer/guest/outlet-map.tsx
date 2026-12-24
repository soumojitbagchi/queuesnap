"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";

export type MapOutlet = { id: string; name: string; latitude: number; longitude: number };

type Props = { outlets: MapOutlet[]; selected: string | null; onSelect: (id: string) => void; position: { latitude: number; longitude: number } | null; fitResults?: boolean };
const styleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL || (process.env.NODE_ENV === "development" ? "https://demotiles.maplibre.org/style.json" : "");

export function OutletMap({ outlets, selected, onSelect, position, fitResults = false }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!styleUrl || !container.current) return;
    let disposed = false;
    void import("maplibre-gl").then(({ Map, NavigationControl, setWorkerUrl, getVersion }) => {
      if (disposed || !container.current) return;
      try {
        // Turbopack does not reliably preserve the worker’s shared-module path.
        setWorkerUrl(`/vendor/maplibre-gl/${getVersion()}/maplibre-gl-worker.mjs`);
        const map = new Map({ container: container.current, style: styleUrl, center: [88.3639, 22.5726], zoom: 10 });
        mapRef.current = map;
        map.addControl(new NavigationControl({ showCompass: false }), "top-right");
        map.on("load", () => { if (!disposed) setReady(true); });
        map.on("error", () => { if (!disposed && !map.isStyleLoaded()) setError("The map could not load. You can still use the outlet list."); });
      } catch { if (!disposed) setError("The map is unavailable on this device. You can still use the outlet list."); }
    }).catch(() => { if (!disposed) setError("The map could not load. You can still use the outlet list."); });
    return () => { disposed = true; markersRef.current.forEach(marker => marker.remove()); markersRef.current = []; mapRef.current?.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let disposed = false;
    void import("maplibre-gl").then(({ Marker }) => {
      if (disposed) return;
      markersRef.current.forEach(marker => marker.remove());
      markersRef.current = outlets.map(outlet => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `outlet-map-marker${outlet.id === selected ? " is-selected" : ""}`;
        button.setAttribute("aria-label", `Show ${outlet.name}`);
        button.addEventListener("click", () => onSelectRef.current(outlet.id));
        return new Marker({ element: button }).setLngLat([outlet.longitude, outlet.latitude]).addTo(map);
      });
    });
    return () => { disposed = true; };
  }, [outlets, selected, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const outlet = outlets.find(item => item.id === selected);
    if (outlet) map.flyTo({ center: [outlet.longitude, outlet.latitude], zoom: Math.max(map.getZoom(), 12), essential: false });
  }, [selected, outlets, ready]);

  useEffect(() => {
    if (position && ready) mapRef.current?.flyTo({ center: [position.longitude, position.latitude], zoom: 12, essential: false });
  }, [position, ready]);

  // Address-only matches have no geocoded point; keep their markers in view.
  // Primitive bounds prevent ordinary rerenders or queue refreshes moving the map.
  const west = outlets.length ? Math.min(...outlets.map(outlet => outlet.longitude)) : null;
  const east = outlets.length ? Math.max(...outlets.map(outlet => outlet.longitude)) : null;
  const south = outlets.length ? Math.min(...outlets.map(outlet => outlet.latitude)) : null;
  const north = outlets.length ? Math.max(...outlets.map(outlet => outlet.latitude)) : null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fitResults || position || west === null || east === null || south === null || north === null) return;
    if (west === east && south === north) map.flyTo({ center: [west, south], zoom: 13, essential: false });
    else map.fitBounds([[west, south], [east, north]], { padding: 48, maxZoom: 13, duration: 500, essential: false });
  }, [ready, fitResults, position, west, east, south, north]);

  if (!styleUrl) return <div className="outlet-map-message" role="status">The map is not configured yet. Browse outlets in the list.</div>;
  return <div className="outlet-map-wrap"><div className="outlet-map" ref={container} aria-label="Map of outlets" />{!ready && !error && <p className="outlet-map-overlay" role="status">Loading map…</p>}{error && <p className="outlet-map-overlay" role="alert">{error}</p>}</div>;
}
