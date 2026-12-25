export type HoursInput = { kind: "weekly" | "exception"; day?: number; date?: string; closed: boolean; opening: string | null; closing: string | null; reason?: string | null };

export function validateHours(value: unknown): HoursInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (data.kind !== "weekly" && data.kind !== "exception") return null;
  const allowed = data.kind === "weekly" ? ["kind", "day", "closed", "opening", "closing"] : ["kind", "date", "closed", "opening", "closing", "reason"];
  if (Object.keys(data).some(key => !allowed.includes(key)) || typeof data.closed !== "boolean") return null;
  if (data.kind === "weekly" && (!Number.isInteger(data.day) || (data.day as number) < 0 || (data.day as number) > 6)) return null;
  if (data.kind === "exception") {
    if (typeof data.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return null;
    const date = new Date(`${data.date}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== data.date) return null;
    if (data.reason != null && (typeof data.reason !== "string" || data.reason.length > 200 || /\p{Cc}/u.test(data.reason))) return null;
  }
  const validTime = (time: unknown): time is string => typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  if (data.closed ? data.opening !== null || data.closing !== null : !validTime(data.opening) || !validTime(data.closing) || data.opening === data.closing) return null;
  return data as HoursInput;
}
