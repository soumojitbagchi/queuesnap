import test from "node:test";
import assert from "node:assert/strict";
import { distanceKm } from "../src/lib/distance.ts";

test("distance is zero at the same point and symmetric across coordinates", () => {
  const a = { latitude: 22.5726, longitude: 88.3639 };
  const b = { latitude: 22.6, longitude: 88.37 };
  assert.equal(distanceKm(a, a), 0);
  assert.ok(Math.abs(distanceKm(a, b) - distanceKm(b, a)) < 1e-9);
  assert.ok(distanceKm(a, b) > 3 && distanceKm(a, b) < 4);
});
