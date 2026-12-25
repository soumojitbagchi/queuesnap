import { executeOutletMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { readSmallJson } from "@/lib/outlet-request";
import { allowQueueRequest, getQueueActor, queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";
import { qrHoursJoin, qrWithinHours } from "@/lib/outlet-qr-server";

type Context = { params: Promise<{ id: string }> };
type Ticket = { id: string; number: number; status: string };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!queueUuid.test(id)) return queueError(404);
  try {
    const result = await db.execute<{ accepting: boolean; staff: unknown[] }>(sql`
      SELECT COALESCE(q.accepting AND ${qrWithinHours} AND (bs.max_queue_size IS NULL OR q.active_count < bs.max_queue_size) AND EXISTS (SELECT 1 FROM services active_service WHERE active_service.location_id = l.id AND active_service.is_active), false) AS accepting,
        COALESCE((SELECT json_agg(json_build_object('id', st.id, 'name', st.name) ORDER BY st.name, st.id)
          FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = l.id
          JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = l.id
          WHERE st.business_id = b.id AND st.is_active AND sa.status = 'AVAILABLE' AND sa.available_from <= now()
            AND (sa.available_until IS NULL OR sa.available_until > now()) AND bs.allow_staff_selection), '[]'::json) AS staff
      FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
      JOIN business_settings bs ON bs.location_id = l.id LEFT JOIN outlet_queues q ON q.location_id = l.id
      WHERE l.id = ${id}::uuid AND l.status = 'ACTIVE' AND b.status = 'ACTIVE'
        AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
        AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
        AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
    `);
    if (!result.rows.length) return queueError(404, "Outlet unavailable.");
    return Response.json({ queue: result.rows[0] }, { headers: queueHeaders });
  } catch { return queueError(503, "Queue availability is temporarily unavailable."); }
}

export async function POST(request: Request, { params }: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  const { id } = await params;
  if (!queueUuid.test(id)) return queueError(404);
  try {
    if (!await allowQueueRequest(request, "join")) return queueError(429, "Too many requests. Please try again later.");
    const actor = await getQueueActor(request.headers);
    if (!actor) return queueError(401, "Start a guest session or sign in before joining.");
    const body = await readSmallJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return queueError(400, "Check your details and try again.");
    const data = body as Record<string, unknown>;
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const phone = typeof data.phone === "string" ? data.phone.trim() : "";
    const serviceId = typeof data.serviceId === "string" ? data.serviceId : "";
    const requestId = typeof data.requestId === "string" ? data.requestId : "";
    const preferred = data.preferredStaffId === null ? null : typeof data.preferredStaffId === "string" ? data.preferredStaffId : "invalid";
    if (Object.keys(data).sort().join(",") !== "name,phone,preferredStaffId,requestId,serviceId" || !name || name.length > 100 || /\p{Cc}/u.test(name) || !/^[+0-9 ()-]{7,32}$/.test(phone) || phone.replace(/\D/g, "").length < 7 || !queueUuid.test(serviceId) || !queueUuid.test(requestId) || (preferred !== null && !queueUuid.test(preferred))) return queueError(400, "Check your name, phone, service and staff selection.");
    const userId = actor.kind === "user" ? actor.id : null;
    const guestId = actor.kind === "guest" ? actor.id : null;
    const findExisting = () => db.execute<Ticket>(sql`SELECT id, number, status FROM queue_tickets WHERE location_id = ${id}::uuid AND request_id = ${requestId}::uuid AND (user_id = ${userId}::uuid OR guest_session_id = ${guestId}::uuid) LIMIT 1`);
    try {
      const result = await executeOutletMutation<Ticket>(id, { userId, sessionId: actor.kind === "user" ? actor.sessionId : null, guestId }, sql`
        WITH existing AS (
          SELECT id, number, status FROM queue_tickets WHERE location_id = ${id}::uuid AND request_id = ${requestId}::uuid AND (user_id = ${userId}::uuid OR guest_session_id = ${guestId}::uuid)
        ), eligible AS (
          SELECT l.id, bs.max_queue_size FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
            JOIN business_settings bs ON bs.location_id = l.id JOIN services s ON s.location_id = l.id AND s.id = ${serviceId}::uuid AND s.is_active
          WHERE l.id = ${id}::uuid AND l.status = 'ACTIVE' AND b.status = 'ACTIVE' AND ${qrWithinHours}
            AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
            AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
            AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
            AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
            AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
            AND (${preferred}::uuid IS NULL OR (bs.allow_staff_selection AND EXISTS (
              SELECT 1 FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id AND sl.location_id = l.id
                JOIN staff_availability sa ON sa.staff_id = st.id AND sa.location_id = l.id
              WHERE st.id = ${preferred}::uuid AND st.business_id = b.id AND st.is_active AND sa.status = 'AVAILABLE'
                AND sa.available_from <= now() AND (sa.available_until IS NULL OR sa.available_until > now()))))
        ), reserved AS (
          UPDATE outlet_queues q SET active_count = q.active_count + 1, last_number = q.last_number + 1, updated_at = now()
          FROM eligible e WHERE q.location_id = e.id AND q.accepting AND (e.max_queue_size IS NULL OR q.active_count < e.max_queue_size)
            AND NOT EXISTS (SELECT 1 FROM existing) RETURNING q.location_id, q.last_number
        ), inserted AS (
          INSERT INTO queue_tickets (location_id, service_id, preferred_staff_id, user_id, guest_session_id, request_id, number, customer_name, customer_phone)
          SELECT location_id, ${serviceId}::uuid, ${preferred}::uuid, ${userId}::uuid, ${guestId}::uuid, ${requestId}::uuid, last_number, ${name}, ${phone} FROM reserved
          RETURNING id, number, status
        ) SELECT id, number, status FROM inserted UNION ALL SELECT id, number, status FROM existing
      `);
      if (!result.rows.length) {
        const existing = await findExisting();
        if (existing.rows[0]) return Response.json({ ticket: existing.rows[0] }, { headers: queueHeaders });
        return queueError(409, "This queue is not accepting customers or the selected service or staff is unavailable.");
      }
      return Response.json({ ticket: result.rows[0] }, { status: 201, headers: queueHeaders });
    } catch {
      // A concurrent retry can lose the unique-key race. Return only this actor's ticket.
      const existing = await findExisting();
      if (existing.rows[0]) return Response.json({ ticket: existing.rows[0] }, { headers: queueHeaders });
      throw new Error("Queue write failed");
    }
  } catch { return queueError(503, "Could not join the queue. Retry using the same request."); }
}
