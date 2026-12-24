import test from "node:test";
import assert from "node:assert/strict";
import { outletPathFromQr } from "../src/lib/qr-payload.ts";

const id = "2b3a8c14-4363-42d1-862c-bf5118251b69";
const origin = "https://xflow.example";
test("only recognizes same-origin public outlet detail links", () => {
  assert.equal(outletPathFromQr(`/customer/outlet/${id}`, origin), `/customer/outlet/${id}`);
  assert.equal(outletPathFromQr(`${origin}/customer/outlet/${id}/`, origin), `/customer/outlet/${id}`);
  assert.equal(outletPathFromQr("/customer/outlet/sample-barasat-salon", origin), "/customer/outlet/sample-barasat-salon");
  for (const input of [`https://evil.example/customer/outlet/${id}`, `https://xflow.example.evil.example/customer/outlet/${id}`, `//evil.example/customer/outlet/${id}`, `https://user@xflow.example/customer/outlet/${id}`, `javascript:alert(1)`, `/customer/outlet/${id}?next=https://evil.example`, `/customer/outlet/${id}#fragment`, `/customer/outlet/../../business`, `/business/${id}`, `/customer/outlet/not-an-id`, `\u0000/customer/outlet/${id}`, "x".repeat(2049)]) assert.equal(outletPathFromQr(input, origin), null, input);
});

test("recognizes time-limited outlet QR links only on the same origin", () => {
  const token = "A".repeat(43);
  assert.equal(outletPathFromQr(`${origin}/q/${token}`, origin), `/q/${token}`);
  assert.equal(outletPathFromQr(`/q/${token}`, origin), `/q/${token}`);
  for (const value of [`https://evil.example/q/${token}`, `/q/${token}?next=/business`, `/q/${token}#x`, `/q/${token.slice(1)}`, `/q/${token}%2f`]) assert.equal(outletPathFromQr(value, origin), null);
});
