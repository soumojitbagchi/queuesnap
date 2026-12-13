import test from "node:test";
import assert from "node:assert/strict";
import { canManageBusiness } from "../src/lib/business-authorization.ts";

const owner = { kind: "verified", userId: "owner" };
const approved = { ownerId: "owner", status: "ACTIVE", verificationStatuses: ["APPROVED"] };

test("management requires an authenticated, currently verified owner", () => {
  assert.equal(canManageBusiness({ kind: "unauthenticated" }, approved), false);
  assert.equal(canManageBusiness({ kind: "unverified" }, approved), false);
  assert.equal(canManageBusiness({ kind: "verified", userId: "other" }, approved), false);
  assert.equal(canManageBusiness(owner, null), false);
  assert.equal(canManageBusiness(owner, { ...approved, status: "INACTIVE" }), false);
  assert.equal(canManageBusiness(owner, approved), true);
});

test("management fails closed for absent, non-approved or ambiguous business reviews", () => {
  for (const verificationStatuses of [[], [null], ["PENDING"], ["UNDER_REVIEW"], ["REJECTED"], ["APPROVED", "APPROVED"], ["APPROVED", "REJECTED"]]) {
    assert.equal(canManageBusiness(owner, { ...approved, verificationStatuses }), false, JSON.stringify(verificationStatuses));
  }
});
