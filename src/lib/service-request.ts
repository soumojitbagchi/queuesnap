import { readSmallJson } from "./outlet-request";

export type ServiceInput = { name: string; description: string; price: string; durationMinutes: number };
export function validateService(value: unknown): ServiceInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).sort().join(",") !== "description,durationMinutes,name,price") return null;
  if (typeof input.name !== "string" || typeof input.description !== "string" || typeof input.price !== "string") return null;
  const name = input.name.trim(), description = input.description.trim(), price = input.price.trim();
  if (!name || [...name].length > 150 || [...description].length > 1000 || /\p{Cc}/u.test(name + description)) return null;
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(price)) return null;
  if (typeof input.durationMinutes !== "number" || !Number.isSafeInteger(input.durationMinutes) || input.durationMinutes < 1 || input.durationMinutes > 1440) return null;
  return { name, description, price, durationMinutes: input.durationMinutes };
}
export async function readService(request: Request): Promise<ServiceInput | null> {
  return validateService(await readSmallJson(request));
}
