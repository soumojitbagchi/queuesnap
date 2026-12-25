import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { authOrigins } from "@/lib/auth";
import { hasTrustedOrigin } from "@/lib/business-request";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { readOutlet } from "@/lib/outlet-request";

const headers = { "Cache-Control": "no-store" };
const error = (status: number) => Response.json({ error: "Request could not be completed" }, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  if (!uuid.test(id)) return error(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute<{ outlets: unknown[] }>(sql`
      SELECT COALESCE(json_agg(json_build_object('id', l.id, 'name', l.name, 'city', l.city, 'status', l.status, 'verificationStatus',
        (SELECT CASE WHEN count(*) = 1 THEN min(v.status::text) ELSE NULL END FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET')) ORDER BY l.created_at DESC)
        FILTER (WHERE l.id IS NOT NULL), '[]'::json) AS outlets
      FROM businesses b LEFT JOIN business_locations l ON l.business_id = b.id
      WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid
      GROUP BY b.id
    `);
    if (!result.rows.length) return error(404);
    return Response.json({ outlets: result.rows[0].outlets }, { headers });
  } catch { return error(500); }
}

export async function POST(request: Request, { params }: Context) {
  if (!authOrigins.some(origin => hasTrustedOrigin(request, origin))) return error(403);
  const { id } = await params;
  if (!uuid.test(id)) return error(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const data = await readOutlet(request);
    if (!data) return error(400);
    const slug = `outlet-${randomUUID()}`;
    // All three inserts are atomic. Re-check ownership, account verification and
    // business review state in the same statement as the write.
    const result = await executeVerifiedBusinessMutation<{ id: string; name: string }>(id, user, sql`
      WITH eligible AS (
        SELECT b.id, b.owner_id FROM businesses b JOIN users u ON u.id = b.owner_id
        WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND b.status = 'ACTIVE' AND u.email_verified = true
          AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED'))
      ), new_outlet AS (
        INSERT INTO business_locations (business_id, name, slug, address, city, state, postal_code, country_code, latitude, longitude, timezone, phone)
        SELECT id, ${data.name}, ${slug}, ${data.address}, ${data.city}, ${data.state}, ${data.postalCode}, ${data.countryCode}, ${data.latitude}, ${data.longitude}, ${data.timezone}, ${data.phone} FROM eligible
        RETURNING id, name, business_id
      ), settings AS (
        INSERT INTO business_settings (owner_id, location_id) SELECT e.owner_id, o.id FROM new_outlet o JOIN eligible e ON e.id = o.business_id RETURNING location_id
      ), review AS (
        INSERT INTO verifications (type, location_id, status, submitted_by) SELECT 'OUTLET', o.id, 'PENDING', e.owner_id FROM new_outlet o JOIN eligible e ON e.id = o.business_id RETURNING location_id
      )
      SELECT o.id, o.name FROM new_outlet o JOIN settings s ON s.location_id = o.id JOIN review v ON v.location_id = o.id
    `);
    if (!result.rows.length) return error(403);
    return Response.json({ outlet: result.rows[0] }, { status: 201, headers });
  } catch { return error(500); }
}
