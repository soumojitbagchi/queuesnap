export type StaffScheduleInterval = { start: string; end: string };
export type StaffScheduleInput = {
  weekly: { day: number; intervals: StaffScheduleInterval[] }[];
  exceptions: { date: string; intervals: StaffScheduleInterval[] }[];
};

// Exceptions replace shifts starting that date, not an overnight spillover.
export const STAFF_SCHEDULE_LIMITS = { weeklyDays: 7, exceptions: 366, intervalsPerDay: 24 } as const;

const DAY = 24 * 60;
const WEEK = 7 * DAY;
const DAY_MS = 24 * 60 * 60 * 1000;
type Span = { start: number; end: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function timeMinutes(value: unknown): number | null {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

function readIntervals(value: unknown): Span[] | null {
  if (!Array.isArray(value) || value.length > STAFF_SCHEDULE_LIMITS.intervalsPerDay) return null;
  const spans: Span[] = [];
  for (const interval of value) {
    if (!isRecord(interval) || !hasKeys(interval, ["start", "end"])) return null;
    const start = timeMinutes(interval.start);
    const end = timeMinutes(interval.end);
    if (start === null || end === null || start === end) return null;
    spans.push({ start, end: end < start ? end + DAY : end });
  }
  return spans;
}

function overlaps(spans: Span[]): boolean {
  const sorted = [...spans].sort((a, b) => a.start - b.start || a.end - b.end);
  let end = -Infinity;
  for (const span of sorted) {
    if (span.start < end) return true;
    end = Math.max(end, span.end);
  }
  return false;
}

function dateTimestamp(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
  return timestamp;
}

/** Overlapping shifts require explicit confirmation from the caller. */
export function validateStaffSchedule(value: unknown, confirmOverlaps = false): StaffScheduleInput | null {
  if (!isRecord(value) || !hasKeys(value, ["weekly", "exceptions"]) ||
      !Array.isArray(value.weekly) || value.weekly.length > STAFF_SCHEDULE_LIMITS.weeklyDays ||
      !Array.isArray(value.exceptions) || value.exceptions.length > STAFF_SCHEDULE_LIMITS.exceptions) return null;

  const weekly = new Map<number, Span[]>();
  for (const entry of value.weekly) {
    if (!isRecord(entry) || !hasKeys(entry, ["day", "intervals"]) ||
        typeof entry.day !== "number" || !Number.isInteger(entry.day) || entry.day < 0 || entry.day > 6 || weekly.has(entry.day)) return null;
    const intervals = readIntervals(entry.intervals);
    if (!intervals) return null;
    weekly.set(entry.day, intervals);
  }

  // Duplicate the week to check the Saturday/Sunday boundary.
  const weeklySpans: Span[] = [];
  for (const [day, intervals] of weekly) {
    for (const span of intervals) {
      for (const offset of [0, WEEK]) weeklySpans.push({ start: day * DAY + span.start + offset, end: day * DAY + span.end + offset });
    }
  }
  if (!confirmOverlaps && overlaps(weeklySpans)) return null;

  const exceptions = new Map<number, Span[]>();
  for (const entry of value.exceptions) {
    if (!isRecord(entry) || !hasKeys(entry, ["date", "intervals"])) return null;
    const date = dateTimestamp(entry.date);
    const intervals = readIntervals(entry.intervals);
    if (date === null || !intervals || exceptions.has(date)) return null;
    exceptions.set(date, intervals);
  }

  // Any overlap affected by an exception begins on that date or a neighbor.
  // Use UTC only for Gregorian date arithmetic, never for time-zone conversion.
  const datesToCheck = new Set<number>();
  for (const date of exceptions.keys()) {
    datesToCheck.add(date - DAY_MS);
    datesToCheck.add(date);
    datesToCheck.add(date + DAY_MS);
  }
  for (const date of datesToCheck) {
    const spans: Span[] = [];
    for (const offset of [0, 1]) {
      const current = date + offset * DAY_MS;
      const intervals = exceptions.get(current) ?? weekly.get(new Date(current).getUTCDay()) ?? [];
      for (const span of intervals) spans.push({ start: offset * DAY + span.start, end: offset * DAY + span.end });
    }
    if (!confirmOverlaps && overlaps(spans)) return null;
  }
  return value as StaffScheduleInput;
}
