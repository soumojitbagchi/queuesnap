import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { outletCapabilityPredicate } from "@/lib/outlet-capability-policy";
import { readSmallJson } from "@/lib/outlet-request";
import { queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string; outletId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);

  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return queueError(actor.kind === "unauthenticated" ? 401 : 403);

    const result = await db.execute<{ staff: unknown }>(sql`
      SELECT COALESCE((
        SELECT json_agg(json_build_object(
          'id', st.id,
          'name', st.name,
          'isActive', st.is_active,
          'assignmentActive', sl.is_active,
          'availability', sa.status
        ) ORDER BY st.name, st.id)
        FROM staff_locations sl
        JOIN staff st ON st.id = sl.staff_id AND st.business_id = b.id
        LEFT JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = l.id
        WHERE sl.location_id = l.id AND sl.business_id = b.id
      ), '[]'::json) AS staff
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE b.id = ${id}::uuid AND l.id = ${outletId}::uuid
        AND ${outletCapabilityPredicate(actor, { action: "STAFF_MANAGE" })}
    `);
    if (!result.rows[0]) return queueError(404);
    return Response.json({ staff: result.rows[0].staff }, { headers: queueHeaders });
  } catch {
    return queueError(503, "Staff roster could not be loaded.");
  }
}

// Creation is owner-only until delegated writes and revocation use the complete
// shared locking and auditing protocol. The caller-generated ID makes retry safe.
export async function POST(request: Request, { params }: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);
  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return queueError(actor.kind === "unauthenticated" ? 401 : 403);
    const body = await readSmallJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return queueError(400, "Enter a staff name.");
    const data = body as Record<string, unknown>;
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const staffId = typeof data.requestId === "string" ? data.requestId : "";
    if (Object.keys(data).sort().join(",") !== "name,requestId" || !name || [...name].length > 100 || /\p{Cc}/u.test(name) || !queueUuid.test(staffId)) return queueError(400, "Enter a staff name of up to 100 characters.");
    const result = await executeVerifiedBusinessMutation<{ id: string; created: boolean }>(id, actor, sql`
      WITH eligible AS (
        SELECT b.id AS business_id, l.id AS location_id FROM businesses b JOIN business_locations l ON l.business_id = b.id
        WHERE b.id = ${id}::uuid AND l.id = ${outletId}::uuid AND b.owner_id = ${actor.userId}::uuid
          AND b.status = 'ACTIVE' AND l.status = 'ACTIVE'
          AND (SELECT count(*) FROM verifications v WHERE v.type = 'BUSINESS' AND v.business_id = b.id) = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.type = 'BUSINESS' AND v.business_id = b.id AND v.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED'))
          AND (SELECT count(*) FROM verifications v WHERE v.type = 'OUTLET' AND v.location_id = l.id) = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.type = 'OUTLET' AND v.location_id = l.id AND v.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED'))
      ), existing AS (
        SELECT st.id FROM staff st JOIN eligible e ON e.business_id = st.business_id
        JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = e.location_id
        WHERE st.id = ${staffId}::uuid AND st.name = ${name}
      ), created AS (
        INSERT INTO staff (id, business_id, name)
        SELECT ${staffId}::uuid, e.business_id, ${name} FROM eligible e WHERE NOT EXISTS (SELECT 1 FROM existing)
        ON CONFLICT (id) DO NOTHING RETURNING id, business_id
      ), assignment AS (
        INSERT INTO staff_locations (staff_id, location_id, business_id)
        SELECT c.id, e.location_id, e.business_id FROM created c JOIN eligible e ON e.business_id = c.business_id
        RETURNING staff_id, location_id, business_id
      ), event AS (
        INSERT INTO staff_audit_events (business_id, location_id, actor_user_id, action, target_type, target_id)
        SELECT business_id, location_id, ${actor.userId}::uuid, 'STAFF_CREATED', 'STAFF', staff_id FROM assignment RETURNING target_id
      ) SELECT target_id AS id, true AS created FROM event UNION ALL SELECT id, false AS created FROM existing
    `);
    if (!result.rows[0]) return queueError(409, "The staff member could not be added. Refresh and try again.");
    return Response.json({ staff: result.rows[0] }, { status: result.rows[0].created ? 201 : 200, headers: queueHeaders });
  } catch { return queueError(503, "The staff member could not be added. Retry without changing their name."); }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);
  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return queueError(actor.kind === "unauthenticated" ? 401 : 403);
    const body = await readSmallJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return queueError(400, "Enter a staff name.");
    const data = body as Record<string, unknown>;
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const staffId = typeof data.staffId === "string" ? data.staffId : "";
    if (Object.keys(data).sort().join(",") !== "name,staffId" || !name || [...name].length > 100 || /\p{Cc}/u.test(name) || !queueUuid.test(staffId)) return queueError(400, "Enter a staff name of up to 100 characters.");
    const result = await executeVerifiedBusinessMutation(id, actor, sql`
      WITH eligible AS (
        SELECT st.id, st.name FROM staff st JOIN businesses b ON b.id = st.business_id
        JOIN business_locations l ON l.business_id = b.id JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = l.id
        WHERE b.id = ${id}::uuid AND l.id = ${outletId}::uuid AND st.id = ${staffId}::uuid
          AND b.owner_id = ${actor.userId}::uuid AND b.status = 'ACTIVE'
      ), changed AS (
        UPDATE staff st SET name = ${name}, updated_at = now() FROM eligible e
        WHERE st.id = e.id AND e.name <> ${name} RETURNING st.id
      ), event AS (
        INSERT INTO staff_audit_events (business_id, location_id, actor_user_id, action, target_type, target_id)
        SELECT ${id}::uuid, ${outletId}::uuid, ${actor.userId}::uuid, 'STAFF_RENAMED', 'STAFF', id FROM changed RETURNING target_id
      ) SELECT target_id AS id FROM event UNION ALL SELECT id FROM eligible WHERE name = ${name}
    `);
    return result.rows.length ? Response.json({ updated: true }, { headers: queueHeaders }) : queueError(404, "Staff member unavailable.");
  } catch { return queueError(503, "The staff member could not be updated. Please retry."); }
}
