import test from "node:test";
import assert from "node:assert/strict";
import { STAFF_SCHEDULE_LIMITS, validateStaffSchedule } from "../src/lib/staff-schedule-request.ts";

const shift = (start, end) => ({ start, end });
const schedule = (weekly = [], exceptions = []) => ({ weekly, exceptions });
const day = (day, ...intervals) => ({ day, intervals });
const exception = (date, ...intervals) => ({ date, intervals });

test("accepts empty schedules, multiple shifts, overnight and adjacent boundaries", () => {
  const input = schedule([
    day(0, shift("00:00", "02:00"), shift("09:00", "12:00"), shift("12:00", "14:00")),
    day(6, shift("22:00", "00:00")),
  ], [exception("2028-02-29", shift("21:00", "02:00"))]);
  assert.deepEqual(validateStaffSchedule(input), input);
  assert.deepEqual(validateStaffSchedule(schedule()), schedule());
});

test("rejects weekly overlaps within a day, across midnight and across the week boundary", () => {
  assert.equal(validateStaffSchedule(schedule([day(1, shift("09:00", "12:00"), shift("11:59", "13:00"))])), null);
  assert.equal(validateStaffSchedule(schedule([day(1, shift("22:00", "03:00")), day(2, shift("02:59", "05:00"))])), null);
  assert.equal(validateStaffSchedule(schedule([day(6, shift("22:00", "03:00")), day(0, shift("02:59", "05:00"))])), null);
  assert.ok(validateStaffSchedule(schedule([day(6, shift("22:00", "03:00")), day(0, shift("03:00", "05:00"))])));
});

test("confirmed overlaps are accepted without relaxing shape and time validation", () => {
  const input = schedule([day(1, shift("22:00", "03:00")), day(2, shift("02:00", "05:00"))]);
  assert.equal(validateStaffSchedule(input), null);
  assert.deepEqual(validateStaffSchedule(input, true), input);
  assert.equal(validateStaffSchedule(schedule([day(1, shift("09:00", "09:00"))]), true), null);
});

test("exceptions replace shifts starting on their date but not prior overnight shifts", () => {
  const weekly = [day(1, shift("22:00", "02:00")), day(2, shift("09:00", "12:00"))];
  assert.ok(validateStaffSchedule(schedule(weekly, [exception("2028-02-29", shift("02:00", "05:00"))])));
  assert.equal(validateStaffSchedule(schedule(weekly, [exception("2028-02-29", shift("01:59", "05:00"))])), null);
  assert.ok(validateStaffSchedule(schedule(weekly, [exception("2028-02-28"), exception("2028-02-29", shift("01:00", "05:00"))])));
  assert.equal(validateStaffSchedule(schedule([], [exception("2028-02-28", shift("23:00", "02:00")), exception("2028-02-29", shift("01:00", "03:00"))])), null);
  assert.equal(validateStaffSchedule(schedule([day(2, shift("01:00", "03:00"))], [exception("2028-02-28", shift("23:00", "02:00"))])), null);
  assert.equal(validateStaffSchedule(schedule([], [exception("2028-02-29", shift("09:00", "12:00"), shift("11:00", "13:00"))])), null);
});

test("validates shapes, duplicates, wall times and Gregorian dates", () => {
  for (const invalid of [null, [], {}, { ...schedule(), timezone: "UTC" }, schedule([day(7)]), schedule([day(1), day(1)]), schedule([day(0.5)]), schedule([], [exception("2028-02-29"), exception("2028-02-29")]), schedule([], [exception("2027-02-29")]), schedule([], [exception("0000-01-01")]), schedule([], [exception("2028-2-29")]), schedule([day(1, shift("24:00", "03:00"))]), schedule([day(1, shift("09:00", "09:00"))]), schedule([day(1, shift("9:00", "10:00"))]), schedule([{ day: 1, intervals: [], extra: true }]), schedule([day(1, { start: "09:00", end: "10:00", extra: true })])]) {
    assert.equal(validateStaffSchedule(invalid), null, JSON.stringify(invalid));
  }
  assert.ok(validateStaffSchedule(schedule([], [exception("2028-02-29")])));
});

test("enforces bounded arrays", () => {
  assert.equal(validateStaffSchedule(schedule(Array.from({ length: 8 }, (_, i) => day(i)))), null);
  assert.equal(validateStaffSchedule(schedule([], Array.from({ length: STAFF_SCHEDULE_LIMITS.exceptions + 1 }, () => exception("2028-01-01")))), null);
  assert.equal(validateStaffSchedule(schedule([day(1, ...Array.from({ length: STAFF_SCHEDULE_LIMITS.intervalsPerDay + 1 }, () => shift("09:00", "10:00")))])), null);
});
