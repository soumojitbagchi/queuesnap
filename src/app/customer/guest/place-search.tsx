"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parsePlaces, type Place } from "@/lib/place-search";

const endpoint = process.env.NEXT_PUBLIC_GEOCODER_URL || (process.env.NODE_ENV === "development" ? "https://photon.komoot.io/api/" : "");
type Props = { onChoosePlace: (place: Place) => void; onSearchText: (query: string) => void; onChooseService: (query: string) => void };

export function PlaceSearch({ onChoosePlace, onSearchText, onChooseService }: Props) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [choice, setChoice] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    controller.current?.abort(); setPlaces([]); setChoice(""); setMessage("");
    if (value.length < 2 || value.length > 100) { setMessage("Enter between 2 and 100 characters."); return; }
    const request = new AbortController(); controller.current = request; setPending(true);
    const lookup = async (url: string) => { const response = await fetch(url, { signal: request.signal, credentials: "omit" }); if (!response.ok) throw new Error(); return response.json(); };
    const geocoder = endpoint ? (async () => {
      const provider = new AbortController();
      const abort = () => provider.abort();
      request.signal.addEventListener("abort", abort, { once: true });
      const timeout = setTimeout(abort, 4000);
      try {
        const url = new URL(endpoint); url.searchParams.set("q", value); url.searchParams.set("limit", "5");
        const response = await fetch(url, { signal: provider.signal, credentials: "omit" });
        if (!response.ok) throw new Error();
        return parsePlaces(await response.json());
      } finally { clearTimeout(timeout); request.signal.removeEventListener("abort", abort); }
    })() : Promise.resolve([] as Place[]);
    const [services, addresses, locationResults] = await Promise.allSettled([
      lookup(`/api/outlets?q=${encodeURIComponent(value)}`),
      lookup(`/api/outlets?location=${encodeURIComponent(value)}`),
      geocoder,
    ]);
    if (request.signal.aborted) return;
    setPending(false);
    const serviceFound = services.status === "fulfilled" && Array.isArray(services.value.outlets) && services.value.outlets.length > 0;
    const addressFound = addresses.status === "fulfilled" && Array.isArray(addresses.value.outlets) && addresses.value.outlets.length > 0;
    const found = locationResults.status === "fulfilled" ? locationResults.value : [];
    const exactPlace = found.find(place => place.label.split(",")[0].trim().toLowerCase() === value.toLowerCase());
    if (services.status === "fulfilled" && addresses.status === "fulfilled") {
      if (serviceFound && !addressFound && !exactPlace) { onChooseService(value); return; }
      if (addressFound && !serviceFound) { if (exactPlace) onChoosePlace(exactPlace); else onSearchText(value); return; }
      if (!serviceFound && !addressFound && exactPlace) { onChoosePlace(exactPlace); return; }
    }
    setPlaces(found); setChoice(value);
    if (services.status === "rejected" || addresses.status === "rejected") setMessage("Search could not check all outlets. Choose how to search or try again.");
    else if (!serviceFound && !addressFound && !found.length) setMessage("No exact match found. Try another search or choose how to search.");
    else setMessage("Choose a matching place or search for the service.");
  }
  return <div className="place-search unified-search"><form onSubmit={search}><label htmlFor="place-query">Search services or locations</label><div className="discovery-search-row"><input id="place-query" type="search" autoComplete="off" maxLength={100} value={query} onChange={event => { controller.current?.abort(); setPending(false); setQuery(event.target.value); setChoice(""); setPlaces([]); setMessage(""); }} placeholder="Try haircut or Barasat" /><button type="submit" className="business-secondary" disabled={pending}>{pending ? "Searching…" : "Search"}</button></div><small>Searches outlets; your query may also be sent to the place search provider.</small></form>{pending && <p role="status">Searching…</p>}{message && <p role="status">{message}</p>}{choice && <div className="unified-search-options"><ul className="place-results" aria-label="Search choices">{places.map(place => <li key={place.id}><button type="button" onClick={() => { onChoosePlace(place); setChoice(""); setPlaces([]); setMessage(""); }}>{place.label} <span> · Place</span></button></li>)}<li><button type="button" onClick={() => { onSearchText(choice); setChoice(""); setPlaces([]); setMessage(""); }}>Search outlet addresses for “{choice}”</button></li><li><button type="button" onClick={() => { onChooseService(choice); setChoice(""); setPlaces([]); setMessage(""); }}>Find “{choice}” as a service or business</button></li></ul></div>}<small>Place data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a></small></div>;
}
