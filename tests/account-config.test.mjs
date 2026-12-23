import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

test("account recovery uses expiring reset links, verified email and session revocation", async () => {
  const filename = fileURLToPath(new URL("../src/lib/auth.ts", import.meta.url));
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: filename }).outputText;
  const mod = new Module(filename), require = createRequire(filename); mod.filename = filename;
  const old = Object.fromEntries(["BETTER_AUTH_URL_main", "BETTER_AUTH_URL_backup", "BETTER_AUTH_SECRET", "google_clienet_id", "google_clienet_secret"].map(k => [k, process.env[k]]));
  Object.assign(process.env, { BETTER_AUTH_URL_main: "http://localhost:3000", BETTER_AUTH_URL_backup: "", BETTER_AUTH_SECRET: "test-only-secret", google_clienet_id: "test", google_clienet_secret: "test" });
  let options, background, credentialExists = true; const emails = [];
  mod.require = id => {
    if (id === "better-auth") return { betterAuth: value => { options = value; return {}; } };
    if (id === "better-auth/adapters/drizzle") return { drizzleAdapter: () => ({}) };
    if (id === "next/server") return { after: fn => { background = fn; } };
    if (id === "drizzle-orm") return { and: (...args) => args, eq: (...args) => args };
    if (id === "@/db") return { db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => credentialExists ? [{ id: "account" }] : [] }) }) }) } };
    if (id === "@/db/schema") return { accounts: { id: "id", userId: "userId", providerId: "providerId" } };
    if (id === "@/lib/mail") return { sendVerificationEmail: async () => {}, sendPasswordResetEmail: async (...args) => { emails.push(args); } };
    return require(id);
  };
  try {
    mod._compile(source, filename);
    assert.equal(options.emailAndPassword.requireEmailVerification, true);
    assert.equal(options.emailAndPassword.resetPasswordTokenExpiresIn, 3600);
    assert.equal(options.emailAndPassword.revokeSessionsOnPasswordReset, true);
    assert.ok(options.rateLimit.customRules["/request-password-reset"]);
    await options.emailAndPassword.sendResetPassword({ user: { id: "user", email: "person@example.test" }, url: "https://example.test/reset" });
    assert.equal(emails.length, 0); assert.equal(typeof background, "function");
    await background(); assert.deepEqual(emails, [["person@example.test", "https://example.test/reset"]]);
    credentialExists = false;
    await options.emailAndPassword.sendResetPassword({ user: { id: "social-only", email: "person@example.test" }, url: "https://example.test/reset" });
    await background(); assert.equal(emails.length, 1);
  } finally { for (const [key, value] of Object.entries(old)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});
