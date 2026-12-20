export type OutletInput = { name: string; address: string; city: string; state: string; postalCode: string; countryCode: string; latitude: number; longitude: number; timezone: string; phone: string };

export function normalizeOutletTimezone(value: string): string | null {
  const timezone = value.trim().toLowerCase() === "kolkata" ? "Asia/Kolkata" : value.trim();
  if (!timezone) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); return timezone; } catch { return null; }
}

export function validateOutlet(value: unknown): OutletInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const limits = { name: 150, address: 500, city: 100, state: 100, postalCode: 20, countryCode: 2, timezone: 100, phone: 20 } as const;
  const fields: Record<string, string> = {};
  if (Object.keys(data).sort().join(",") !== [...Object.keys(limits), "latitude", "longitude"].sort().join(",")) return null;
  for (const [key, limit] of Object.entries(limits)) {
    const item = data[key];
    if (typeof item !== "string") return null;
    const text = item.trim();
    if (!text || [...text].length > limit || /\p{Cc}/u.test(text)) return null;
    fields[key] = text;
  }
  if (!/^[A-Z]{2}$/.test(fields.countryCode)) return null;
  if (typeof data.latitude !== "number" || !Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90 || typeof data.longitude !== "number" || !Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180) return null;
  const timezone = normalizeOutletTimezone(fields.timezone);
  if (!timezone) return null;
  return { name: fields.name, address: fields.address, city: fields.city, state: fields.state, postalCode: fields.postalCode, countryCode: fields.countryCode, timezone, phone: fields.phone, latitude: data.latitude, longitude: data.longitude };
}

export async function readSmallJson(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("content-type") ?? "") || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch { return null; }
}

export async function readOutlet(request: Request): Promise<OutletInput | null> {
  return validateOutlet(await readSmallJson(request));
}
