import test from "node:test";
import assert from "node:assert/strict";
import { sampleOutlets, sampleOutletsEnabled } from "../src/lib/sample-outlets.ts";

test("Barasat fixtures are labelled and provide distinct outlets and services", () => {
  const barasat = sampleOutlets.filter(outlet => outlet.city === "Barasat");
  assert.equal(barasat.length, 2);
  assert.equal(new Set(barasat.map(outlet => outlet.id)).size, 2);
  for (const outlet of barasat) {
    assert.equal(outlet.sample, true);
    assert.match(outlet.address, /fictional/i);
    assert.ok(outlet.services.length > 0);
    assert.ok(outlet.services.every(service => service.durationMinutes > 0));
  }
});

test("sample outlets require explicit opt-in and development mode", () => {
  const before = { node: process.env.NODE_ENV, flag: process.env.DISCOVERY_SAMPLE_OUTLETS };
  try {
    process.env.NODE_ENV = "production";
    process.env.DISCOVERY_SAMPLE_OUTLETS = "true";
    assert.equal(sampleOutletsEnabled(), false);
    process.env.NODE_ENV = "development";
    process.env.DISCOVERY_SAMPLE_OUTLETS = "false";
    assert.equal(sampleOutletsEnabled(), false);
    process.env.DISCOVERY_SAMPLE_OUTLETS = "true";
    assert.equal(sampleOutletsEnabled(), true);
  } finally {
    if (before.node === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before.node;
    if (before.flag === undefined) delete process.env.DISCOVERY_SAMPLE_OUTLETS; else process.env.DISCOVERY_SAMPLE_OUTLETS = before.flag;
  }
});
