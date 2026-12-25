import { executeTicketMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { allowQueueRequest, getQueueAccess, queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  if (!queueUuid.test(id)) return queueError(404);
  try {
    const access = await getQueueAccess(request.headers);
    if (!access) return queueError(404, "Ticket unavailable.");
    const { userId, guestId } = access;
    const result = await db.execute(sql`
      SELECT t.id, t.number, t.status, t.customer_name AS "customerName", t.created_at AS "createdAt", s.name AS service,
        l.name AS outlet, l.id AS "outletId", st.name AS "preferredStaff", assigned.name AS "assignedStaff"
      FROM queue_tickets t JOIN services s ON s.id = t.service_id JOIN business_locations l ON l.id = t.location_id
        LEFT JOIN staff st ON st.id = t.preferred_staff_id LEFT JOIN staff assigned ON assigned.id = t.assigned_staff_id
      WHERE t.id = ${id}::uuid AND (t.user_id = ${userId}::uuid OR t.guest_session_id = ${guestId}::uuid) LIMIT 1
    `);
    if (!result.rows[0]) return queueError(404, "Ticket unavailable.");
    return Response.json({ ticket: result.rows[0] }, { headers: queueHeaders });
  } catch { return queueError(503, "Ticket is temporarily unavailable."); }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  const { id } = await params;
  if (!queueUuid.test(id)) return queueError(404);
  try {
    if (!await allowQueueRequest(request, "cancel")) return queueError(429, "Too many requests. Please try again later.");
    const access = await getQueueAccess(request.headers);
    if (!access) return queueError(404, "Ticket unavailable.");
    const { userId, guestId } = access;
    const result = await executeTicketMutation(id, access, sql`
      WITH changed AS (
        UPDATE queue_tickets t SET status = 'CANCELLED', updated_at = now()
        FROM business_settings bs WHERE t.id = ${id}::uuid AND bs.location_id = t.location_id AND bs.allow_customer_cancellation
          AND t.status = 'WAITING' AND (t.user_id = ${userId}::uuid OR t.guest_session_id = ${guestId}::uuid)
        RETURNING t.id, t.location_id
      ), adjusted AS (
        UPDATE outlet_queues q SET active_count = q.active_count - 1, updated_at = now()
        FROM changed c WHERE q.location_id = c.location_id RETURNING q.location_id
      ) SELECT changed.id FROM changed JOIN adjusted ON adjusted.location_id = changed.location_id
    `);
    if (!result.rows.length) return queueError(409, "This ticket cannot be cancelled. It may already have been called or cancelled.");
    return Response.json({ cancelled: true }, { headers: queueHeaders });
  } catch { return queueError(503, "Could not cancel the ticket. Please refresh before trying again."); }
}
