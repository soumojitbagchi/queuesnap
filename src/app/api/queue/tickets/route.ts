import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getQueueAccess, queueError, queueHeaders } from "@/lib/queue-server";

export async function GET(request: Request) {
  try {
    const access = await getQueueAccess(request.headers);
    if (!access) return Response.json({ tickets: [] }, { headers: queueHeaders });
    const { userId, guestId } = access;
    const result = await db.execute(sql`
      SELECT t.id, t.number, t.status, t.created_at AS "createdAt", s.name AS service, l.name AS outlet
      FROM queue_tickets t JOIN services s ON s.id = t.service_id JOIN business_locations l ON l.id = t.location_id
      WHERE (t.user_id = ${userId}::uuid OR t.guest_session_id = ${guestId}::uuid)
        AND t.status IN ('WAITING', 'CALLED', 'IN_PROGRESS') ORDER BY t.created_at DESC LIMIT 100
    `);
    return Response.json({ tickets: result.rows }, { headers: queueHeaders });
  } catch { return queueError(503, "Your tickets are temporarily unavailable."); }
}
