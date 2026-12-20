import test from "node:test";
import assert from "node:assert/strict";
import { fetchBusinessDetails } from "../src/lib/fetch-business-details.ts";

test("retries a transient read once, but does not retry an authorization response", async () => {
  const previous = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async () => new Response(null, { status: ++calls === 1 ? 500 : 200 });
    assert.equal((await fetchBusinessDetails("business", new AbortController().signal)).status, 200);
    assert.equal(calls, 2);
    calls = 0;
    globalThis.fetch = async () => { calls++; return new Response(null, { status: 403 }); };
    assert.equal((await fetchBusinessDetails("business", new AbortController().signal)).status, 403);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = previous; }
});

test("limits a stalled read and honours navigation cancellation", async () => {
  const previous = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async (_url, options) => {
      calls++;
      return new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }));
    };
    await assert.rejects(fetchBusinessDetails("business", new AbortController().signal, 5), { name: "AbortError" });
    assert.equal(calls, 2);
    calls = 0;
    const controller = new AbortController();
    const result = fetchBusinessDetails("business", controller.signal, 1000);
    controller.abort();
    await assert.rejects(result, { name: "AbortError" });
    assert.equal(calls, 1);
  } finally { globalThis.fetch = previous; }
});
