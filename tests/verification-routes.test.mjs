import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = "20000000-0000-4000-8000-000000000001", user = "10000000-0000-4000-8000-000000000001";
function load(path, state) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = name => {
    if (name === "drizzle-orm") return { sql: (parts, ...values) => ({ text: parts.join("?"), values }) };
    if (name === "@/lib/business-mutation-lock") { const execute = async (_id, query) => { state.queries.push(query); return { rows: state.responses.shift() ?? [] }; }; return { executeVerifiedBusinessMutation: (id, _actor, query) => execute(id, query), executeReviewMutation: (id, _actor, query) => execute(id, query) }; }
    if (name === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.responses.shift() ?? [] }; } } };
    if (name === "@/lib/queue-server") return { queueUuid: uuid, trustedQueueRequest: request => request.headers.get("origin") === "http://localhost:3000" };
    if (name === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    if (name === "@/lib/reviewer-server") return { getReviewer: async () => state.reviewer, allowVerificationSubmission: async () => true };
    if (name === "@/lib/verification-request") return { readVerificationSubmission: async () => ({ details: {}, photo: { data: null, type: null }, document: { data: null, type: null } }) };
    if (name === "@/lib/mail") return { sendReviewDecisionEmail: async () => {} };
    if (name === "@/lib/auth") return { authOrigins: ["http://localhost:3000"] };
    if (name === "next/server") return { after: () => {} };
    return require(name);
  };
  mod._compile(source, filename); return mod.exports;
}
function reviewRequest(action, note = "", origin = "http://localhost:3000") { return new Request("http://localhost:3000/api/reviews", { method: "PATCH", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ id, action, note }) }); }

test("review decisions require reviewer access, a trusted origin and a reason", async () => {
  const state = { reviewer: null, queries: [], responses: [] }, route = load("../src/app/api/reviews/route.ts", state);
  assert.equal((await route.PATCH(reviewRequest("APPROVED", "", "http://evil.test"))).status, 403);
  assert.equal((await route.PATCH(reviewRequest("APPROVED"))).status, 403);
  state.reviewer = { id: user }; assert.equal((await route.PATCH(reviewRequest("REJECTED"))).status, 400);
  state.responses.push([]); assert.equal((await route.PATCH(reviewRequest("MORE_INFO", "Please clarify"))).status, 409);
  assert.match(state.queries[0].text, /s\.state = 'SUBMITTED'/); assert.match(state.queries[0].text, /verification_events/);
});

test("private evidence requires owner or reviewer access and is served as an attachment", async () => {
  const state = { actor: { kind: "verified", userId: user }, reviewer: null, queries: [], responses: [] }, route = load("../src/app/api/verification/[id]/evidence/route.ts", state), ctx = { params: Promise.resolve({ id }) };
  const request = new Request("http://localhost/api/verification/id/evidence?kind=photo");
  state.responses.push([]); assert.equal((await route.GET(request, ctx)).status, 404);
  assert.ok(state.queries[0].values.includes(user)); assert.match(state.queries[0].text, /b\.owner_id/);
  state.responses.push([{ data: Buffer.from("image").toString("base64"), type: "image/png" }]);
  const response = await route.GET(request, ctx); assert.equal(response.status, 200); assert.match(response.headers.get("content-disposition"), /attachment/); assert.equal(response.headers.get("x-content-type-options"), "nosniff"); assert.equal(response.headers.get("cache-control"), "private, no-store");
});
