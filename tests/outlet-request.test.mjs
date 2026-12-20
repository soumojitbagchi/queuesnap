import test from "node:test";
import assert from "node:assert/strict";
import { validateOutlet, readOutlet } from "../src/lib/outlet-request.ts";

const valid = { name: "Main outlet", address: "10 Main Street", city: "Barasat", state: "West Bengal", postalCode: "700124", countryCode: "IN", latitude: 22.72, longitude: 88.48, timezone: "Asia/Kolkata", phone: "+913300000000" };

test("accepts valid coordinates and trims owner-provided details", () => {
  assert.deepEqual(validateOutlet({ ...valid, name: "  Main outlet  " }), valid);
  assert.equal(validateOutlet({ ...valid, latitude: -90, longitude: 180 }).latitude, -90);
  assert.equal(validateOutlet({ ...valid, timezone: " Kolkata " }).timezone, "Asia/Kolkata");
  assert.equal(validateOutlet({ ...valid, timezone: "kolkata" }).timezone, "Asia/Kolkata");
});

test("rejects invalid, incomplete, extra or unsafe outlet data", () => {
  for (const changes of [{ latitude: 91 }, { longitude: -181 }, { latitude: null }, { latitude: "22" }, { name: " \u0000 " }, { countryCode: "I1" }, { timezone: "Not/A_Zone" }, { extra: "ignored" }, { phone: "" }]) {
    assert.equal(validateOutlet({ ...valid, ...changes }), null, JSON.stringify(changes));
  }
  assert.equal(validateOutlet({ ...valid, latitude: NaN }), null);
});

test("rejects incorrect content types, malformed and oversized requests", async () => {
  assert.equal(await readOutlet(new Request("http://localhost", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(valid) })), null);
  assert.equal(await readOutlet(new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: "{" })), null);
  assert.equal(await readOutlet(new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: "x".repeat(5000) })), null);
  assert.deepEqual(await readOutlet(new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(valid) })), valid);
});
