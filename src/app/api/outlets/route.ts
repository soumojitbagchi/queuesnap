import { sql } from "drizzle-orm";
import { db } from "@/db";
import { distanceKm } from "@/lib/distance";
import { sampleOutlets, sampleOutletsEnabled } from "@/lib/sample-outlets";
import { qrHoursJoin, qrWithinHours } from "@/lib/outlet-qr-server";

type Row = { id: string; name: string; business: string; address: string; city: string; latitude: number; longitude: number; services: string[]; distance: number | null; queueAccepting: boolean | null; sample?: boolean };
const headers = { "Cache-Control": "no-store" };
const pageSize = 50;

// Search is applied to all eligible outlets before ordering and pagination.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const term = (params.get("q") ?? "").trim();
  const location = (params.get("location") ?? "").trim();
  const offsetText = params.get("offset") ?? "0";
  const latText = params.get("lat"), lngText = params.get("lng"), radiusText = params.get("radius");
  const lat = latText === null ? null : Number(latText), lng = lngText === null ? null : Number(lngText);
  const radius = radiusText === null ? null : Number(radiusText);
  if (term.length > 100 || location.length > 160 || /\p{Cc}/u.test(term + location) || !/^\d{1,7}$/.test(offsetText) || Number(offsetText) > 1000000 ||
    (lat === null) !== (lng === null) || (lat !== null && (latText?.trim() === "" || !Number.isFinite(lat) || Math.abs(lat) > 90)) ||
    (lng !== null && (lngText?.trim() === "" || !Number.isFinite(lng) || Math.abs(lng) > 180)) ||
    (radius !== null && (lat === null || ![5, 10, 25].includes(radius)))) {
    return Response.json({ error: "Invalid search parameters." }, { status: 400, headers });
  }
  const offset = Number(offsetText), includeSamples = sampleOutletsEnabled();
  const take = includeSamples ? offset + pageSize + 1 : pageSize + 1;
  const skip = includeSamples ? 0 : offset;
  try {
    const result = await db.execute<Row>(sql`
      SELECT * FROM (
        SELECT l.id::text AS id, l.name, b.name AS business, l.address, l.city, l.latitude, l.longitude,
          ARRAY(SELECT s.name FROM services s WHERE s.location_id = l.id AND s.is_active ORDER BY (position(lower(${term}) in lower(s.name)) > 0) DESC, s.name, s.id LIMIT 3) AS services,
          COALESCE((SELECT q.accepting AND ${qrWithinHours} AND (bs.max_queue_size IS NULL OR q.active_count < bs.max_queue_size) AND EXISTS (SELECT 1 FROM services active_service WHERE active_service.location_id = l.id AND active_service.is_active) FROM outlet_queues q JOIN business_settings bs ON bs.location_id = q.location_id WHERE q.location_id = l.id), false) AS "queueAccepting",
          CASE WHEN ${lat}::double precision IS NULL THEN NULL ELSE
            12742.0176 * asin(sqrt(LEAST(1.0, GREATEST(0.0,
              power(sin(radians(l.latitude - ${lat}::double precision) / 2), 2) +
              cos(radians(${lat}::double precision)) * cos(radians(l.latitude)) * power(sin(radians(l.longitude - ${lng}::double precision) / 2), 2))))) END AS distance
        FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
        WHERE l.status = 'ACTIVE' AND b.status = 'ACTIVE'
          AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
          AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
          AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
          AND (${term} = '' OR position(lower(${term}) in lower(l.name)) > 0 OR position(lower(${term}) in lower(b.name)) > 0
            OR EXISTS (SELECT 1 FROM services s WHERE s.location_id = l.id AND s.is_active AND position(lower(${term}) in lower(s.name)) > 0))
          AND (${location} = '' OR position(lower(${location}) in lower(l.address)) > 0 OR position(lower(${location}) in lower(l.city)) > 0
            OR position(lower(${location}) in lower(l.state)) > 0 OR position(lower(${location}) in lower(l.postal_code)) > 0)
      ) matches
      WHERE ${radius}::double precision IS NULL OR distance <= ${radius}::double precision
      ORDER BY distance ASC NULLS LAST, lower(name), id LIMIT ${take} OFFSET ${skip}
    `);
    const samples: Row[] = includeSamples ? sampleOutlets.filter(outlet => (!location || [outlet.address, outlet.city].some(value => value.toLowerCase().includes(location.toLowerCase()))) && (!term || [outlet.name, outlet.business, ...outlet.services.map(s => s.name)].some(value => value.toLowerCase().includes(term.toLowerCase())))).map(outlet => ({ id: outlet.id, name: outlet.name, business: outlet.business, address: outlet.address, city: outlet.city, latitude: outlet.latitude, longitude: outlet.longitude, sample: true, queueAccepting: null, services: outlet.services.map(s => s.name).slice(0, 3), distance: lat === null || lng === null ? null : distanceKm({ latitude: lat, longitude: lng }, outlet) })).filter(outlet => radius === null || (outlet.distance !== null && outlet.distance <= radius)) : [];
    const rows = [...result.rows, ...samples];
    if (samples.length) rows.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id));
    const start = includeSamples ? offset : 0;
    return Response.json({ outlets: rows.slice(start, start + pageSize), hasMore: rows.length > start + pageSize && offset < 1000000 }, { headers });
  } catch {
    return Response.json({ error: "Outlets are temporarily unavailable." }, { status: 503, headers });
  }
}
