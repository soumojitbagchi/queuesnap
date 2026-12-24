import test from "node:test";
import assert from "node:assert/strict";
import { readVerificationSubmission } from "../src/lib/verification-request.ts";

function form() {
  const value = new FormData();
  for (const [key, text] of Object.entries({ contactName: "Owner", contactPhone: "1234567890", businessType: "Salon", description: "Hair care", role: "Owner", link: "https://example.com" })) value.set(key, text);
  return value;
}
function request(value) { return new Request("http://localhost", { method: "POST", body: value }); }
const png = () => new File([new Uint8Array([137,80,78,71,13,10,26,10,0])], "store.png", { type: "image/png" });

test("business submission validates fields and optional evidence", async () => {
  const value = form(), result = await readVerificationSubmission(request(value), "business");
  assert.equal(result.details.businessType, "Salon"); assert.equal(result.photo.data, null);
  value.set("link", "javascript:alert(1)"); assert.equal(await readVerificationSubmission(request(value), "business"), null);
  value.set("link", "https://example.com"); value.append("contactName", "Other"); assert.equal(await readVerificationSubmission(request(value), "business"), null);
});

test("outlet photo is required, size-limited and checked by file content", async () => {
  const value = form(); assert.equal(await readVerificationSubmission(request(value), "outlet"), null);
  value.set("photo", new File(["not an image"], "fake.png", { type: "image/png" }));
  assert.equal(await readVerificationSubmission(request(value), "outlet"), null);
  value.set("photo", png()); const result = await readVerificationSubmission(request(value), "outlet");
  assert.equal(result.photo.type, "image/png");
  value.set("photo", new File([new Uint8Array(2 * 1024 * 1024 + 1)], "large.png"));
  assert.equal(await readVerificationSubmission(request(value), "outlet"), null);
});
