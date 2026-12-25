import "server-only";

import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { BusinessActor } from "./business-authorization";

// Policy is evaluated inside the locked mutation, with businesses b and
// business_locations l in scope. A profile assignment is not an access grant.
type Role = "MANAGER" | "LEADER" | "STAFF";
type GrantTarget = { userId: SQLWrapper; currentRole: SQLWrapper };
export type OutletAction = "QUEUE" | "INTAKE" | "QR" | "AUDIT" | "STAFF_MANAGE" | "STAFF_TARGET" | "INVITE" | "GRANT_CREATE" | "GRANT_CHANGE" | "GRANT_REVOKE";
export type OutletCapabilityRequest =
  | { action: "QUEUE" | "INTAKE" | "QR" | "AUDIT" | "STAFF_MANAGE" }
  | { action: "STAFF_TARGET"; userId: SQLWrapper }
  | { action: "INVITE"; role: Role }
  | { action: "GRANT_CREATE"; role: Role; userId: SQLWrapper }
  | { action: "GRANT_CHANGE"; role: Role; target: GrantTarget }
  | { action: "GRANT_REVOKE"; target: GrantTarget };

const denied = () => sql`false`;
const isRole = (value: unknown): value is Role => value === "MANAGER" || value === "LEADER" || value === "STAFF";
const isExpression = (value: unknown): value is SQLWrapper => value !== null && typeof value === "object" && typeof (value as SQLWrapper).getSQL === "function";

export function outletCapabilityPredicate(actor: BusinessActor, request: OutletCapabilityRequest): SQL {
  if (!actor || actor.kind !== "verified" || typeof actor.userId !== "string" || !actor.userId || !request || typeof request !== "object") return denied();
  let delegated: SQL;
  let targetGuard: SQL = sql`true`;
  let ownerRequiresApproval = true;
  switch (request.action) {
    case "QUEUE":
    case "QR":
      delegated = sql`oa.role::text in ('MANAGER', 'LEADER', 'STAFF')`;
      break;
    case "INTAKE":
      delegated = sql`oa.role::text in ('MANAGER', 'LEADER')`;
      break;
    case "AUDIT":
      ownerRequiresApproval = false;
      delegated = sql`oa.role::text in ('MANAGER', 'LEADER')`;
      break;
    case "STAFF_MANAGE":
      ownerRequiresApproval = false;
      delegated = sql`oa.role::text in ('MANAGER', 'LEADER')`;
      break;
    // This authorizes only outlet-scoped changes; business-wide profile edits
    // must separately require the owner even when this predicate succeeds.
    case "STAFF_TARGET":
      if (!isExpression(request.userId)) return denied();
      ownerRequiresApproval = false;
      delegated = sql`((${request.userId}) is null or ((${request.userId}) <> ${actor.userId}::uuid and (${request.userId}) <> b.owner_id))
        and ((oa.role::text = 'MANAGER' and not exists (
          select 1 from outlet_access target_access where target_access.location_id = l.id
            and target_access.user_id = (${request.userId}) and target_access.revoked_at is null and target_access.role::text = 'MANAGER'
        )) or (oa.role::text = 'LEADER' and not exists (
          select 1 from outlet_access target_access where target_access.location_id = l.id
            and target_access.user_id = (${request.userId}) and target_access.revoked_at is null and target_access.role::text in ('MANAGER', 'LEADER')
        )))`;
      break;
    case "INVITE":
      if (!isRole(request.role)) return denied();
      ownerRequiresApproval = false;
      delegated = request.role === "STAFF" ? sql`oa.role::text in ('MANAGER', 'LEADER')`
        : request.role === "LEADER" ? sql`oa.role::text = 'MANAGER'` : denied();
      break;
    case "GRANT_CREATE":
      if (!isRole(request.role) || !isExpression(request.userId)) return denied();
      ownerRequiresApproval = false;
      targetGuard = sql`${request.userId} is not null and ${request.userId} <> ${actor.userId}`;
      delegated = request.role === "STAFF" ? sql`oa.role::text in ('MANAGER', 'LEADER')`
        : request.role === "LEADER" ? sql`oa.role::text = 'MANAGER'` : denied();
      break;
    case "GRANT_CHANGE":
      if (!isRole(request.role) || !request.target || !isExpression(request.target.userId) || !isExpression(request.target.currentRole)) return denied();
      ownerRequiresApproval = false;
      targetGuard = sql`${request.target.userId} is not null and ${request.target.userId} <> ${actor.userId} and ${request.target.currentRole}::text in ('MANAGER', 'LEADER', 'STAFF', 'VIEWER')`;
      delegated = request.role === "STAFF" ? sql`(oa.role::text = 'MANAGER' and ${request.target.currentRole}::text in ('LEADER', 'STAFF')) or (oa.role::text = 'LEADER' and ${request.target.currentRole}::text = 'STAFF')`
        : request.role === "LEADER" ? sql`oa.role::text = 'MANAGER' and ${request.target.currentRole}::text in ('LEADER', 'STAFF')` : denied();
      break;
    case "GRANT_REVOKE":
      if (!request.target || !isExpression(request.target.userId) || !isExpression(request.target.currentRole)) return denied();
      ownerRequiresApproval = false;
      targetGuard = sql`${request.target.userId} is not null and ${request.target.userId} <> ${actor.userId} and ${request.target.currentRole}::text in ('MANAGER', 'LEADER', 'STAFF', 'VIEWER')`;
      delegated = sql`(oa.role::text = 'MANAGER' and ${request.target.currentRole}::text in ('LEADER', 'STAFF')) or (oa.role::text = 'LEADER' and ${request.target.currentRole}::text = 'STAFF')`;
      break;
    default:
      return denied();
  }
  const approved = sql`((select count(*) from verifications policy_v where policy_v.business_id = b.id and policy_v.type = 'BUSINESS') = 1
    and exists (select 1 from verifications policy_v where policy_v.business_id = b.id and policy_v.type = 'BUSINESS' and policy_v.status = 'APPROVED'))`;
  return sql`(
    l.business_id = b.id and b.status = 'ACTIVE'
    and exists (select 1 from users policy_user where policy_user.id = ${actor.userId}::uuid and policy_user.email_verified = true)
    and (${targetGuard})
    and ((b.owner_id = ${actor.userId}::uuid and (${ownerRequiresApproval ? approved : sql`true`})) or (${approved} and exists (
      select 1 from outlet_access oa where oa.location_id = l.id and oa.user_id = ${actor.userId}::uuid
        and oa.revoked_at is null and (${delegated})
    )))
  )`;
}
