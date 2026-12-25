import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function loadQueue(state) {
  const filename = fileURLToPath(new URL("../src/lib/queue-server.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  mod.require = id => {
    if (id === "server-only") return {};
    if (id === "drizzle-orm") return { sql: (strings, ...values) => ({ text: strings.join("?"), values }) };
    if (id === "@/db") return { db: { execute: async query => { state.queries.push(query); return { rows: state.rows }; } } };
    if (id === "@/lib/auth") return { auth: { api: { getSession: async () => state.session } }, authOrigins: ["http://localhost:3000"] };
    if (id === "@/lib/business-request") return { hasTrustedOrigin: (request, origin) => request.headers.get("origin") === origin };
    return require(id);
  };
  mod._compile(source, filename); return mod.exports;
}

test("signed-in and browser guest tickets remain accessible without linking identities", async () => {
  const userId = "10000000-0000-4000-8000-000000000001", guestId = "50000000-0000-4000-8000-000000000001", sessionId = "60000000-0000-4000-8000-000000000001";
  const state = { queries: [], rows: [{ id: guestId }], session: { user: { id: userId }, session: { id: sessionId } } };
  const queue = loadQueue(state), token = "A".repeat(43), headers = new Headers({ cookie: `xflow_queue_guest=${token}` });
  assert.deepEqual(await queue.getQueueAccess(headers), { userId, sessionId, guestId });
  assert.deepEqual(await queue.getQueueActor(headers), { kind: "user", id: userId, sessionId });
  assert.equal(state.queries[0].values.includes(token), false);
  state.session = null;
  assert.deepEqual(await queue.getQueueActor(headers), { kind: "guest", id: guestId });
  assert.equal(await queue.getQueueAccess(new Headers({ cookie: "xflow_queue_guest=invalid" })), null);
});
