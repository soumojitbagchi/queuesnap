import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sampleOutlets, sampleOutletsEnabled } from "@/lib/sample-outlets";

const headers = { "Cache-Control": "no-store" };
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sample = sampleOutletsEnabled() ? sampleOutlets.find(outlet => outlet.id === id) : undefined;
  if (sample) {
    return Response.json({ outlet: { ...sample, timezone: "Asia/Kolkata", hours: Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 0, opening: day === 0 ? null : "09:00:00", closing: day === 0 ? null : "18:00:00" })) } }, { headers });
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Outlet not found" }, { status: 404, headers });
  }
  try {
    const result = await db.execute(sql`
      SELECT l.id, l.name, b.name AS business, l.address, l.city, l.state, l.postal_code AS "postalCode", l.country_code AS "countryCode", l.phone, l.latitude, l.longitude, l.timezone,
        COALESCE((SELECT json_agg(json_build_object('day', h.day_of_week, 'closed', h.is_closed, 'opening', h.opening_time, 'closing', h.closing_time) ORDER BY h.day_of_week) FROM business_operating_hours h WHERE h.location_id = l.id), '[]'::json) AS hours,
        COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.name, 'description', s.description, 'price', s.price::text, 'durationMinutes', s.duration_minutes) ORDER BY s.name, s.id) FROM services s WHERE s.location_id = l.id AND s.is_active), '[]'::json) AS services
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE l.id = ${id}::uuid AND l.status = 'ACTIVE' AND b.status = 'ACTIVE'
        AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
        AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
        AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
      LIMIT 1
    `);
    if (!result.rows[0]) return Response.json({ error: "Outlet not found" }, { status: 404, headers });
    return Response.json({ outlet: result.rows[0] }, { headers });
  } catch {
    return Response.json({ error: "Outlet details are temporarily unavailable" }, { status: 503, headers });
  }
}
