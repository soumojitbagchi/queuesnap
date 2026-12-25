import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { outletCapabilityPredicate } from "@/lib/outlet-capability-policy";
import { queueError, queueHeaders, queueUuid } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string; outletId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id, outletId } = await params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return queueError(404);
  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return queueError(actor.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute(sql`
      SELECT COALESCE((SELECT json_agg(json_build_object(
        'id', e.id, 'actor', u.name, 'action', e.action, 'targetType', e.target_type,
        'targetId', e.target_id, 'targetLabel', CASE
          WHEN e.target_type = 'TICKET' AND t.number IS NOT NULL THEN 'Ticket ' || t.number::text
          WHEN e.target_type = 'STAFF' AND st.name IS NOT NULL THEN st.name
          WHEN e.target_type = 'QUEUE' THEN 'Queue'
          WHEN e.target_type = 'QR' THEN 'QR code'
          ELSE e.target_type END, 'createdAt', e.created_at
      ) ORDER BY e.created_at DESC, e.id DESC) FROM (
        SELECT * FROM staff_audit_events WHERE business_id = b.id AND location_id = l.id
        ORDER BY created_at DESC, id DESC LIMIT 100
      ) e JOIN users u ON u.id = e.actor_user_id
        LEFT JOIN queue_tickets t ON e.target_type = 'TICKET' AND t.id = e.target_id AND t.location_id = l.id
        LEFT JOIN staff st ON e.target_type = 'STAFF' AND st.id = e.target_id AND st.business_id = b.id), '[]'::json) AS events
      FROM businesses b JOIN business_locations l ON l.business_id = b.id
      WHERE b.id = ${id}::uuid AND l.id = ${outletId}::uuid AND ${outletCapabilityPredicate(actor, { action: "AUDIT" })}
    `);
    return result.rows[0] ? Response.json({ audit: result.rows[0].events }, { headers: queueHeaders }) : queueError(404);
  } catch { return queueError(503, "Activity history could not be loaded."); }
}
