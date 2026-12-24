import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

test("reviewer access requires a verified account and a server-side allowlist match", async () => {
  const filename = fileURLToPath(new URL("../src/lib/reviewer-server.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename), state = { actor: { kind: "verified", userId: "id" }, user: { id: "id", email: "reviewer@example.test" } };
  mod.filename = filename; mod.require = name => {
    if (name === "server-only") return {};
    if (name === "drizzle-orm") return { and: (...x) => x, eq: (...x) => x, sql: () => ({}) };
    if (name === "@/db") return { db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => state.user ? [state.user] : [] }) }) }) } };
    if (name === "@/db/schema") return { users: { id: "id", email: "email", emailVerified: "verified" } };
    if (name === "@/lib/businesses-server") return { getVerifiedBusinessUser: async () => state.actor };
    return require(name);
  };
  mod._compile(source, filename); const saved = process.env.VERIFICATION_REVIEWER_EMAILS;
  try {
    process.env.VERIFICATION_REVIEWER_EMAILS = "REVIEWER@example.test";
    assert.equal((await mod.exports.getReviewer(new Headers())).id, "id");
    state.actor = { kind: "unverified" }; assert.equal(await mod.exports.getReviewer(new Headers()), null);
    state.actor = { kind: "verified", userId: "id" }; state.user = null; assert.equal(await mod.exports.getReviewer(new Headers()), null);
    state.user = { id: "id", email: "other@example.test" }; assert.equal(await mod.exports.getReviewer(new Headers()), null);
    process.env.VERIFICATION_REVIEWER_EMAILS = ""; assert.equal(await mod.exports.getReviewer(new Headers()), null);
  } finally { if (saved === undefined) delete process.env.VERIFICATION_REVIEWER_EMAILS; else process.env.VERIFICATION_REVIEWER_EMAILS = saved; }
});
