"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parsePlaces, type Place } from "@/lib/place-search";

const endpoint = process.env.NEXT_PUBLIC_GEOCODER_URL || (process.env.NODE_ENV === "development" ? "https://photon.komoot.io/api/" : "");
export type SearchOutlet = { id: string; name: string; business: string; city: string; address: string };

type Props = { outlets: SearchOutlet[]; onChoosePlace: (place: Place) => void; onChooseOutlet: (id: string) => void };

export function PlaceSearch({ outlets, onChoosePlace, onChooseOutlet }: Props) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [matches, setMatches] = useState<SearchOutlet[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    setPlaces([]);
    setMatches([]);
    setMessage("");
    if (value.length < 3 || value.length > 160) { setMessage("Enter at least 3 characters, up to 160."); return; }
    const local = outlets.filter(outlet => `${outlet.name} ${outlet.business} ${outlet.city} ${outlet.address}`.toLowerCase().includes(value.toLowerCase()));
    setMatches(local);
    if (!endpoint) { setMessage("Place search is not configured. Listed outlet matches are shown below."); return; }
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    try {
      const url = new URL(endpoint);
      url.searchParams.set("q", value);
      url.searchParams.set("limit", "5");
      const response = await fetch(url, { signal: request.signal, credentials: "omit" });
      if (!response.ok) throw new Error("Search failed");
      const found = parsePlaces(await response.json());
      if (request.signal.aborted) return;
      setPlaces(found);
      if (!found.length && !local.length) setMessage("No matching outlets or places found. Try another search.");
    } catch {
      if (!request.signal.aborted) setMessage("Place search is unavailable. You can still select any listed outlet matches.");
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  function clearResults() { setPlaces([]); setMatches([]); }
  return <div className="place-search"><form onSubmit={search}><label htmlFor="place-query">Find a place or outlet</label><div className="discovery-search-row"><input id="place-query" type="search" autoComplete="off" maxLength={160} value={query} onChange={event => { controller.current?.abort(); setPending(false); setQuery(event.target.value); clearResults(); setMessage(""); }} placeholder="City, address or outlet" /><button type="submit" className="business-secondary" disabled={pending}>{pending ? "Searching…" : "Search"}</button></div><small>Search checks listed outlets and sends your query to the place search provider.</small></form>{pending && <p role="status">Searching for places…</p>}{message && <p role="status">{message}</p>}{matches.length > 0 && <div><p className="search-group-label">Listed outlets</p><ul className="place-results" aria-label="Matching outlets">{matches.map(outlet => <li key={outlet.id}><button type="button" onClick={() => { controller.current?.abort(); setPending(false); onChooseOutlet(outlet.id); setQuery(outlet.name); clearResults(); setMessage("Outlet selected on the map."); }}>{outlet.name} <span> · {outlet.city}</span></button></li>)}</ul></div>}{places.length > 0 && <div><p className="search-group-label">Places</p><ul className="place-results" aria-label="Place search results">{places.map(place => <li key={place.id}><button type="button" onClick={() => { onChoosePlace(place); setQuery(place.label); clearResults(); setMessage("Location selected. Outlets are sorted by distance."); }}>{place.label}</button></li>)}</ul></div>}<small>Place data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a></small></div>;
}
