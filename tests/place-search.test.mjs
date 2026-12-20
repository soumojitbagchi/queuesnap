import test from "node:test";
import assert from "node:assert/strict";
import { parsePlaces } from "../src/lib/place-search.ts";

test("parses valid place coordinates and ignores malformed results", () => {
  const places = parsePlaces({ features: [
    { geometry: { type: "Point", coordinates: [88.36, 22.57] }, properties: { name: "Kolkata", city: "Kolkata", state: "West Bengal", country: "India" } },
    { geometry: { type: "Point", coordinates: [500, 20] }, properties: { name: "Invalid" } },
    { geometry: { type: "Point", coordinates: [1, 2] }, properties: {} },
  ] });
  assert.equal(places.length, 1);
  assert.equal(places[0].label, "Kolkata, West Bengal, India");
  assert.equal(places[0].latitude, 22.57);
  assert.equal(places[0].longitude, 88.36);
});

test("rejects malformed upstream responses", () => {
  assert.throws(() => parsePlaces({ features: null }));
});
