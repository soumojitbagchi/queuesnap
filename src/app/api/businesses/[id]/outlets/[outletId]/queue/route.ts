import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { readSmallJson } from "@/lib/outlet-request";
import { queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";
import { qrHoursJoin, qrWithinHours } from "@/lib/outlet-qr-server";

type Context = { params: Promise<{ id: string; outletId: string }> };
export async function GET(request: Request, { params }: Context) {
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return queueError(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute(sql`
      SELECT COALESCE(q.accepting, false) AS accepting, ${qrWithinHours} AS "withinHours",
        COALESCE((SELECT json_agg(json_build_object('id', st.id, 'name', st.name) ORDER BY st.name, st.id)
          FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = l.id
          JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = l.id
          WHERE st.business_id = b.id AND st.is_active AND sa.status = 'AVAILABLE' AND sa.available_from <= now()
            AND (sa.available_until IS NULL OR sa.available_until > now())
            AND NOT EXISTS (SELECT 1 FROM queue_tickets busy WHERE busy.assigned_staff_id = st.id AND busy.status IN ('CALLED', 'IN_PROGRESS'))), '[]'::json) AS staff,
        COALESCE((SELECT json_agg(json_build_object('id', t.id, 'number', t.number, 'name', t.customer_name, 'phone', t.customer_phone, 'status', t.status, 'service', s.name, 'preferredStaff', st.name, 'assignedStaff', assigned.name) ORDER BY t.number)
          FROM queue_tickets t JOIN services s ON s.id = t.service_id LEFT JOIN staff st ON st.id = t.preferred_staff_id LEFT JOIN staff assigned ON assigned.id = t.assigned_staff_id
          WHERE t.location_id = l.id AND t.status IN ('WAITING', 'CALLED', 'IN_PROGRESS')), '[]'::json) AS tickets
      FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin} LEFT JOIN outlet_queues q ON q.location_id = l.id
      WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND l.id = ${outletId}::uuid
    `);
    if (!result.rows[0]) return queueError(404);
    return Response.json({ queue: result.rows[0] }, { headers: queueHeaders });
  } catch { return queueError(503, "Queue could not be loaded."); }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return queueError(user.kind === "unauthenticated" ? 401 : 403);
    const body = await readSmallJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return queueError(400);
    const data = body as Record<string, unknown>;
    if ((data.action === "open" || data.action === "close") && Object.keys(data).length === 1) {
      const opening = data.action === "open";
      const result = await executeVerifiedBusinessMutation(id, user, sql`
        WITH changed AS (INSERT INTO outlet_queues (location_id, accepting)
        SELECT l.id, ${opening} FROM business_locations l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
        WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND u.email_verified AND l.id = ${outletId}::uuid
          AND (NOT ${opening} OR (b.status = 'ACTIVE' AND l.status = 'ACTIVE'
            AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
            AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
            AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
            AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
            AND EXISTS (SELECT 1 FROM services s WHERE s.location_id = l.id AND s.is_active)))
        ON CONFLICT (location_id) DO UPDATE SET accepting = EXCLUDED.accepting, updated_at = now() RETURNING location_id), event AS (
          INSERT INTO staff_audit_events (business_id, location_id, actor_user_id, action, target_type, target_id)
          SELECT ${id}::uuid, location_id, ${user.userId}::uuid, ${opening ? "QUEUE_OPENED" : "QUEUE_PAUSED"}, 'QUEUE', location_id FROM changed RETURNING target_id
        ) SELECT target_id AS location_id FROM event
      `);
      return result.rows.length ? Response.json({ updated: true }, { headers: queueHeaders }) : queueError(403, "To open the queue, the business and outlet must be approved and active, with at least one active service.");
    }
    if (data.action === "call" && Object.keys(data).sort().join(",") === "action,staffId" && (data.staffId === null || (typeof data.staffId === "string" && queueUuid.test(data.staffId)))) {
      const staffId = data.staffId as string | null;
      const result = await executeVerifiedBusinessMutation(id, user, sql`
        WITH available_staff AS (
          SELECT st.id FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = ${outletId}::uuid
            JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = sl.location_id
            JOIN business_locations l ON l.id = sl.location_id JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
          WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND u.email_verified AND st.business_id = b.id
            AND st.is_active AND sa.status = 'AVAILABLE' AND sa.available_from <= now() AND (sa.available_until IS NULL OR sa.available_until > now())
            AND NOT EXISTS (SELECT 1 FROM queue_tickets busy WHERE busy.assigned_staff_id = st.id AND busy.status IN ('CALLED', 'IN_PROGRESS'))
        ), candidate AS (
          SELECT t.id FROM queue_tickets t JOIN business_locations l ON l.id = t.location_id JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
          WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND u.email_verified AND l.id = ${outletId}::uuid AND t.status = 'WAITING'
            AND (( ${staffId}::uuid IS NULL AND t.preferred_staff_id IS NULL AND NOT EXISTS (
                SELECT 1 FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = l.id
                  JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = l.id
                WHERE st.business_id = b.id AND st.is_active AND sa.status = 'AVAILABLE' AND sa.available_from <= now()
                  AND (sa.available_until IS NULL OR sa.available_until > now())))
              OR ( ${staffId}::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM available_staff WHERE id = ${staffId}::uuid)
                AND (t.preferred_staff_id IS NULL OR t.preferred_staff_id = ${staffId}::uuid)))
          ORDER BY t.number FOR UPDATE OF t SKIP LOCKED LIMIT 1
        ), changed AS (
          UPDATE queue_tickets t SET status = 'CALLED', assigned_staff_id = ${staffId}::uuid, updated_at = now() FROM candidate c WHERE t.id = c.id RETURNING t.id, t.location_id
        ), event AS (
          INSERT INTO staff_audit_events (business_id, location_id, actor_user_id, action, target_type, target_id, after_data)
          SELECT ${id}::uuid, location_id, ${user.userId}::uuid, 'TICKET_CALLED', 'TICKET', id, jsonb_build_object('assignedStaffId', ${staffId}::uuid) FROM changed RETURNING target_id
        ) SELECT target_id AS id FROM event
      `);
      return result.rows.length ? Response.json({ updated: true }, { headers: queueHeaders }) : queueError(409, "No eligible waiting customer or available staff member was found.");
    }
    if ((data.action === "complete" || data.action === "no_show") && Object.keys(data).sort().join(",") === "action,ticketId" && typeof data.ticketId === "string" && queueUuid.test(data.ticketId)) {
      const nextStatus = data.action === "complete" ? "COMPLETED" : "NO_SHOW";
      const result = await executeVerifiedBusinessMutation(id, user, sql`
        WITH changed AS (
          UPDATE queue_tickets t SET status = ${nextStatus}, updated_at = now()
          FROM business_locations l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
          WHERE t.id = ${data.ticketId}::uuid AND t.location_id = l.id AND b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid
            AND u.email_verified AND l.id = ${outletId}::uuid AND (t.status = 'CALLED' OR (${nextStatus} = 'COMPLETED' AND t.status = 'IN_PROGRESS')) RETURNING t.id, t.location_id
        ), adjusted AS (
          UPDATE outlet_queues q SET active_count = q.active_count - 1, updated_at = now() FROM changed c WHERE q.location_id = c.location_id RETURNING q.location_id
        ), event AS (
          INSERT INTO staff_audit_events (business_id, location_id, actor_user_id, action, target_type, target_id)
          SELECT ${id}::uuid, changed.location_id, ${user.userId}::uuid, ${nextStatus === "COMPLETED" ? "TICKET_COMPLETED" : "TICKET_NO_SHOW"}, 'TICKET', changed.id FROM changed JOIN adjusted ON adjusted.location_id = changed.location_id RETURNING target_id
        ) SELECT target_id AS id FROM event
      `);
      return result.rows.length ? Response.json({ updated: true }, { headers: queueHeaders }) : queueError(409, "Ticket cannot be completed in its current state.");
    }
    return queueError(400);
  } catch { return queueError(503, "Queue could not be updated. Please refresh and try again."); }
}
