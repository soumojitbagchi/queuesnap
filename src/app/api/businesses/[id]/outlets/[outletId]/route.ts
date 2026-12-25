import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { qrHoursJoin, qrWithinHours } from "@/lib/outlet-qr-server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => Response.json({ error: "Outlet unavailable." }, { status, headers });
type Context = { params: Promise<{ id: string; outletId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id, outletId } = await params;
  if (!uuid.test(id) || !uuid.test(outletId)) return error(404);
  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return error(actor.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute(sql`
      SELECT l.id, l.name, l.status, l.address, l.city, l.state, l.postal_code AS "postalCode", l.country_code AS "countryCode",
        l.latitude, l.longitude, l.timezone, l.phone, b.name AS "businessName", b.status AS "businessStatus",
        (b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid) AS "customerEligible",
        (SELECT CASE WHEN count(*) = 1 THEN min(v.status::text) ELSE NULL END FROM verifications v WHERE v.type = 'BUSINESS' AND v.business_id = b.id) AS "businessReview",
        (SELECT CASE WHEN count(*) = 1 THEN min(v.status::text) ELSE NULL END FROM verifications v WHERE v.type = 'OUTLET' AND v.location_id = l.id) AS "outletReview",
        (SELECT count(*)::int FROM services s WHERE s.location_id = l.id AND s.is_active) AS "activeServices",
        (SELECT count(*)::int FROM queue_tickets t WHERE t.location_id = l.id AND t.status = 'WAITING') AS "waitingCount",
        COALESCE(q.accepting AND ${qrWithinHours}, false) AS "queueOpen", COALESCE(q.active_count, 0) AS "activeCount", bs.max_queue_size AS "maxQueueSize", (bs.id IS NOT NULL) AS "hasQueueSettings",
        COALESCE((SELECT json_agg(json_build_object('day', h.day_of_week, 'open', h.opening_time, 'close', h.closing_time, 'closed', h.is_closed) ORDER BY h.day_of_week) FROM business_operating_hours h WHERE h.location_id = l.id), '[]'::json) AS hours
      FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
      LEFT JOIN outlet_queues q ON q.location_id = l.id LEFT JOIN business_settings bs ON bs.location_id = l.id
      WHERE b.id = ${id}::uuid AND l.id = ${outletId}::uuid AND b.owner_id = ${actor.userId}::uuid
    `);
    if (result.rows.length !== 1) return error(404);
    return Response.json({ outlet: result.rows[0] }, { headers });
  } catch { return error(503); }
}
