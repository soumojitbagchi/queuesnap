import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

function loadHelper(state) {
  const filename = fileURLToPath(new URL("../src/lib/business-mutation-lock.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename,
  }).outputText;
  const mod = new Module(filename), require = createRequire(filename);
  mod.filename = filename;
  mod.require = name => {
    if (name === "server-only") return {};
    if (name === "@/db") return { db: {
      execute: query => query,
      batch: async queries => {
        state.queries = queries;
        if (state.error) throw state.error;
        return queries.length === 4 ? [{ rows: [] }, { rows: [] }, { rows: [] }, state.result] : [{ rows: [] }, { rows: [{ count: 1 }] }, state.result];
      },
    } };
    return require(name);
  };
  mod._compile(source, filename);
  return mod.exports;
}

const businessId = "00000000-0000-4000-8000-000000000001";
const dialect = new PgDialect();

test("business mutations run after a lock in one READ COMMITTED batch", async () => {
  const state = { result: { rows: [{ id: 42 }] } };
  const { executeBusinessMutation: execute } = loadHelper(state);
  const mutation = sql`UPDATE example SET value = ${"new"} RETURNING id`;
  assert.equal(await execute(businessId, mutation), state.result);
  assert.equal(state.queries.length, 3);
  const [isolation, lock, write] = state.queries.map(query => dialect.sqlToQuery(query));
  assert.equal(isolation.sql, "SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
  assert.match(lock.sql, /SELECT id FROM businesses WHERE id = \$1::uuid FOR NO KEY UPDATE/);
  assert.deepEqual(lock.params, [businessId]);
  assert.match(write.sql, /^UPDATE example SET value = \$1 RETURNING id$/);
  assert.deepEqual(write.params, ["new"]);
});

test("business mutation propagates a failed transaction", async () => {
  const error = new Error("transaction failed");
  const { executeBusinessMutation: execute } = loadHelper({ error });
  await assert.rejects(execute(businessId, sql`SELECT 1`), error);
});

test("verified mutations recheck and lock the current session after the business lock", async () => {
  const state = { result: { rows: [{ id: 42 }] } };
  const { executeVerifiedBusinessMutation: execute } = loadHelper(state);
  const actor = { userId: "00000000-0000-4000-8000-000000000002", sessionId: "00000000-0000-4000-8000-000000000003" };
  assert.equal(await execute(businessId, actor, sql`SELECT 42`), state.result);
  const queries = state.queries.map(query => dialect.sqlToQuery(query));
  assert.match(queries[1].sql, /FOR NO KEY UPDATE/);
  assert.match(queries[2].sql, /auth_sessions.*users.*email_verified/s);
  assert.match(queries[2].sql, /FOR SHARE OF s, u/);
  assert.ok(queries[2].params.includes(actor.sessionId));
  assert.ok(queries[2].params.includes(actor.userId));
});
