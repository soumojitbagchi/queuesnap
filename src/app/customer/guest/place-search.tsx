"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parsePlaces, type Place } from "@/lib/place-search";

const endpoint = process.env.NEXT_PUBLIC_GEOCODER_URL || (process.env.NODE_ENV === "development" ? "https://photon.komoot.io/api/" : "");
type Props = { onChoosePlace: (place: Place) => void; onSearchText: (query: string) => void; onChooseService: (query: string) => void };
type Suggestion = { kind: "service" | "area"; label: string };

export function PlaceSearch({ onChoosePlace, onSearchText, onChooseService }: Props) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [choice, setChoice] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const suggestionController = useRef<AbortController | null>(null);
  const suggestionList = useRef<HTMLUListElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const suggestionCache = useRef(new Map<string, { expires: number; items: Suggestion[] }>());
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const value = query.trim();
    if (!suggestOpen || value.length < 3 || value.length > 100) return;
    const request = new AbortController();
    suggestionController.current = request;
    const timer = setTimeout(() => {
      const key = value.toLocaleLowerCase();
      const cached = suggestionCache.current.get(key);
      if (cached && cached.expires > Date.now()) { setSuggestions(cached.items); return; }
      void fetch(`/api/outlets/suggestions?q=${encodeURIComponent(value)}`, { signal: request.signal, cache: "no-store" })
        .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
        .then(data => {
          if (request.signal.aborted || !Array.isArray(data.suggestions)) return;
          const items: Suggestion[] = data.suggestions.filter((item: unknown): item is Suggestion => !!item && typeof item === "object" && "kind" in item && (item.kind === "service" || item.kind === "area") && "label" in item && typeof item.label === "string" && item.label.length > 0).slice(0, 10);
          if (suggestionCache.current.size >= 30) suggestionCache.current.delete(suggestionCache.current.keys().next().value!);
          suggestionCache.current.set(key, { expires: Date.now() + 60000, items });
          setSuggestions(items);
        }).catch(() => { if (!request.signal.aborted) setSuggestions([]); });
    }, 450);
    return () => { clearTimeout(timer); request.abort(); };
  }, [query, suggestOpen]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    suggestionController.current?.abort(); setSuggestOpen(false); setSuggestions([]);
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
  return <div className="place-search unified-search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSuggestOpen(false); }} onKeyDown={event => { if (event.key === "Escape" && suggestOpen) { setSuggestOpen(false); setSuggestions([]); searchInput.current?.focus(); } }}><form onSubmit={search}><label htmlFor="place-query">Search services or locations</label><div className="discovery-search-row"><input ref={searchInput} id="place-query" type="search" autoComplete="off" maxLength={100} value={query} onFocus={() => setSuggestOpen(true)} onKeyDown={event => { if (event.key === "Escape") { setSuggestOpen(false); setSuggestions([]); } else if (event.key === "ArrowDown" && suggestions.length && suggestOpen) { event.preventDefault(); suggestionList.current?.querySelector("button")?.focus(); } }} onChange={event => { controller.current?.abort(); suggestionController.current?.abort(); setPending(false); setQuery(event.target.value); setSuggestOpen(true); setSuggestions([]); setChoice(""); setPlaces([]); setMessage(""); }} placeholder="Try haircut or Barasat" aria-describedby="search-help" /><button type="submit" className="business-secondary" disabled={pending}>{pending ? "Searching…" : "Search"}</button></div><small id="search-help">Searches outlets; your query may also be sent to the place search provider.</small></form>{suggestOpen && suggestions.length > 0 && <span role="status" className="suggestion-status">{suggestions.length} suggestions available. Press down arrow to browse.</span>}{suggestOpen && suggestions.length > 0 && <ul className="place-results search-suggestions" aria-label="Suggested services and areas" ref={suggestionList}>{suggestions.map(item => <li key={`${item.kind}:${item.label}`}><button type="button" onClick={() => { suggestionController.current?.abort(); setSuggestOpen(false); setSuggestions([]); setChoice(""); setMessage(""); setQuery(item.label); if (item.kind === "service") onChooseService(item.label); else onSearchText(item.label); }}>{item.label}<span>{item.kind === "service" ? "Service" : "Area"}</span></button></li>)}</ul>}{pending && <p role="status">Searching…</p>}{message && <p role="status">{message}</p>}{choice && <div className="unified-search-options"><ul className="place-results" aria-label="Search choices">{places.map(place => <li key={place.id}><button type="button" onClick={() => { onChoosePlace(place); setChoice(""); setPlaces([]); setMessage(""); }}>{place.label} <span> · Place</span></button></li>)}<li><button type="button" onClick={() => { onSearchText(choice); setChoice(""); setPlaces([]); setMessage(""); }}>Search outlet addresses for “{choice}”</button></li><li><button type="button" onClick={() => { onChooseService(choice); setChoice(""); setPlaces([]); setMessage(""); }}>Find “{choice}” as a service or business</button></li></ul></div>}<small>Place data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener noreferrer">Photon</a></small></div>;
}
