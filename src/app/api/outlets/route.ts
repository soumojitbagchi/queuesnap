import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sampleOutlets, sampleOutletsEnabled } from "@/lib/sample-outlets";

// Only explicitly approved, active outlets belonging to approved, active businesses
// are publicly discoverable. Ambiguous or missing reviews fail closed.
export async function GET() {
  try {
    const result = await db.execute<{ id: string; name: string; business: string; address: string; city: string; latitude: number; longitude: number }>(sql`
      SELECT l.id, l.name, b.name AS business, l.address, l.city, l.latitude, l.longitude
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE l.status = 'ACTIVE' AND b.status = 'ACTIVE'
        -- The development seed has invented addresses; never publish it as a real outlet.
        AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
        AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
        AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
      ORDER BY l.name, l.id LIMIT 100
    `);
    const samples = sampleOutletsEnabled() ? sampleOutlets.map(({ id, name, business, address, city, latitude, longitude, sample }) => ({ id, name, business, address, city, latitude, longitude, sample })) : [];
    return Response.json({ outlets: [...result.rows, ...samples] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Outlets are temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
