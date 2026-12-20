export type Place = { id: string; label: string; latitude: number; longitude: number };

/** Validate external GeoJSON before showing it or sending coordinates to the map. */
export function parsePlaces(input: unknown): Place[] {
  if (!input || typeof input !== "object" || !("features" in input) || !Array.isArray(input.features)) throw new Error("Invalid response");
  return input.features.flatMap((feature: unknown, index: number) => {
    if (!feature || typeof feature !== "object") return [];
    const item = feature as { geometry?: { type?: unknown; coordinates?: unknown }; properties?: Record<string, unknown> };
    const coords = item.geometry?.coordinates;
    if (item.geometry?.type !== "Point" || !Array.isArray(coords) || coords.length < 2) return [];
    const [longitude, latitude] = coords;
    if (typeof longitude !== "number" || typeof latitude !== "number" || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
    const p = item.properties || {};
    const names = [p.name, p.street, p.city, p.state, p.country].filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    const label = [...new Set(names)].join(", ");
    return label ? [{ id: `${index}-${longitude}-${latitude}`, label, latitude, longitude }] : [];
  }).slice(0, 5);
}
