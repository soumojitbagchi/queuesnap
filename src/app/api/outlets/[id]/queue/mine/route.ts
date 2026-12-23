import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getQueueAccess, queueError, queueHeaders, queueUuid } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  if (!queueUuid.test(id)) return queueError(404);
  try {
    const access = await getQueueAccess(request.headers);
    if (!access) return Response.json({ tickets: [] }, { headers: queueHeaders });
    const { userId, guestId } = access;
    const result = await db.execute(sql`
      SELECT t.id, t.number, t.status, t.created_at AS "createdAt", s.name AS service
      FROM queue_tickets t JOIN services s ON s.id = t.service_id
      WHERE t.location_id = ${id}::uuid AND (t.user_id = ${userId}::uuid OR t.guest_session_id = ${guestId}::uuid)
        AND t.status IN ('WAITING', 'CALLED', 'IN_PROGRESS') ORDER BY t.number
    `);
    return Response.json({ tickets: result.rows }, { headers: queueHeaders });
  } catch { return queueError(503, "Your tickets are temporarily unavailable."); }
}
