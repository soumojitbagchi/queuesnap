import test from "node:test";
import assert from "node:assert/strict";
import { validateHours } from "../src/lib/hours-request.ts";

test("hours accept overnight intervals and reject invalid dates, times and fields", () => {
  const overnight = { kind: "weekly", day: 1, closed: false, opening: "22:00", closing: "02:00" };
  assert.deepEqual(validateHours(overnight), overnight);
  assert.equal(validateHours({ ...overnight, closing: "22:00" }), null);
  assert.equal(validateHours({ ...overnight, opening: "24:00" }), null);
  assert.equal(validateHours({ ...overnight, day: 7 }), null);
  assert.equal(validateHours({ ...overnight, ownerId: "other" }), null);
  assert.ok(validateHours({ kind: "exception", date: "2028-02-29", closed: true, opening: null, closing: null }));
  assert.equal(validateHours({ kind: "exception", date: "2027-02-29", closed: true, opening: null, closing: null }), null);
  assert.equal(validateHours({ kind: "exception", date: "2028-02-29", closed: true, opening: "09:00", closing: null }), null);
});
