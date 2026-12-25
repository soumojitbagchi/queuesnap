import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

const host = process.env.QUEUESNAP_TEST_PGHOST;
const port = process.env.QUEUESNAP_TEST_PGPORT ?? "5432";
const database = process.env.QUEUESNAP_TEST_PGDATABASE ?? "postgres";
const options = { env: { ...process.env, PGHOST: host, PGPORT: port, PGDATABASE: database }, encoding: "utf8" };
const args = ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"];
const query = sql => execFileSync("psql", [...args, "-c", sql], options).trim();

function client(name) {
  const child = spawn("psql", args, { env: { ...options.env, PGAPPNAME: name }, stdio: ["pipe", "pipe", "pipe"] });
  let output = "", errors = "";
  child.stdout.on("data", data => { output += data.toString(); });
  child.stderr.on("data", data => { errors += data.toString(); });
  return { child, write: sql => child.stdin.write(sql), get output() { return output; }, get errors() { return errors; } };
}

async function until(check, label) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

test("business lock makes a subsequent authorization read see a committed revocation", { skip: !host }, async () => {
  const suffix = randomBytes(6).toString("hex"), schema = `queuesnap_lock_${suffix}`, workerName = `qs_wait_${suffix}`;
  let revoker, worker;
  try {
    query(`CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.businesses (id integer PRIMARY KEY); CREATE TABLE ${schema}.outlet_access (active boolean NOT NULL); CREATE TABLE ${schema}.queue_actions (id integer PRIMARY KEY); INSERT INTO ${schema}.businesses VALUES (1); INSERT INTO ${schema}.outlet_access VALUES (true)`);
    revoker = client(`qs_revoke_${suffix}`);
    revoker.write(`BEGIN; SET TRANSACTION ISOLATION LEVEL READ COMMITTED; SELECT id FROM ${schema}.businesses WHERE id = 1 FOR NO KEY UPDATE; UPDATE ${schema}.outlet_access SET active = false;\n\\echo REVOKED\n`);
    await until(() => revoker.output.includes("REVOKED"), "revocation lock");
    worker = client(workerName);
    worker.write(`BEGIN; SET TRANSACTION ISOLATION LEVEL READ COMMITTED; SELECT id FROM ${schema}.businesses WHERE id = 1 FOR NO KEY UPDATE; INSERT INTO ${schema}.queue_actions SELECT 1 WHERE EXISTS (SELECT 1 FROM ${schema}.outlet_access WHERE active); COMMIT;\n\\echo FINISHED\n`);
    await until(() => query(`SELECT count(*) FROM pg_stat_activity WHERE application_name = '${workerName}' AND wait_event_type = 'Lock'`) === "1", "queue transaction to block");
    revoker.write("COMMIT;\n\\echo COMMITTED\n");
    await until(() => worker.output.includes("FINISHED"), "queue transaction");
    assert.equal(query(`SELECT count(*) FROM ${schema}.queue_actions`), "0");
    assert.equal(query(`SELECT active FROM ${schema}.outlet_access`), "f");
  } finally {
    for (const connection of [revoker, worker]) if (connection) { connection.child.stdin.end("\\q\n"); connection.child.kill(); }
    query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  }
});
