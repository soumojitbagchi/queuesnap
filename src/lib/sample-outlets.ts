// Fictional development fixtures: coordinates indicate an approximate area only.
export const sampleOutlets = [
  { id: "sample-central", name: "Sample — Central Outlet", business: "Sample — XFlow Salon", address: "Sample address, not a real outlet", city: "Kolkata", latitude: 22.5726, longitude: 88.3639, sample: true, services: [{ id: "sample-haircut", name: "Sample haircut", description: "Illustrative service", price: "300.00", durationMinutes: 30 }, { id: "sample-beard", name: "Sample beard trim", description: "Illustrative service", price: "150.00", durationMinutes: 15 }] },
  { id: "sample-north", name: "Sample — North Outlet", business: "Sample — XFlow Salon", address: "Sample address, not a real outlet", city: "Kolkata", latitude: 22.60, longitude: 88.37, sample: true, services: [{ id: "sample-haircut", name: "Sample haircut", description: "Illustrative service", price: "300.00", durationMinutes: 30 }, { id: "sample-wash", name: "Sample hair wash", description: "Illustrative service", price: "200.00", durationMinutes: 20 }] },
  { id: "sample-barasat-salon", name: "Sample — Barasat Salon", business: "Sample — XFlow Salon", address: "Fictional outlet; approximate map location", city: "Barasat", latitude: 22.7215, longitude: 88.4819, sample: true, services: [{ id: "sample-cut", name: "Sample haircut", description: "Illustrative service", price: "250.00", durationMinutes: 30 }, { id: "sample-trim", name: "Sample beard trim", description: "Illustrative service", price: "150.00", durationMinutes: 15 }] },
  { id: "sample-barasat-repair", name: "Sample — Barasat Repair Shop", business: "Sample — XFlow Repairs", address: "Fictional outlet; approximate map location", city: "Barasat", latitude: 22.728, longitude: 88.487, sample: true, services: [{ id: "sample-diagnostic", name: "Sample device check", description: "Illustrative service", price: "200.00", durationMinutes: 20 }, { id: "sample-repair", name: "Sample minor repair", description: "Illustrative service", price: "500.00", durationMinutes: 45 }] },
] as const;

export function sampleOutletsEnabled() {
  return process.env.NODE_ENV === "development" && process.env.DISCOVERY_SAMPLE_OUTLETS === "true";
}
