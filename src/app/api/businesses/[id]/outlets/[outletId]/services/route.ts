import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { authOrigins } from "@/lib/auth";
import { hasTrustedOrigin } from "@/lib/business-request";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { readService } from "@/lib/service-request";

const headers = { "Cache-Control": "no-store" };
const error = (status: number) => Response.json({ error: "Request could not be completed" }, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ id: string; outletId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id, outletId } = await params;
  if (!uuid.test(id) || !uuid.test(outletId)) return error(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute<{ services: unknown[] }>(sql`
      SELECT COALESCE(json_agg(json_build_object('id', s.id, 'name', s.name, 'price', s.price::text, 'durationMinutes', s.duration_minutes, 'isActive', s.is_active) ORDER BY s.created_at DESC)
        FILTER (WHERE s.id IS NOT NULL), '[]'::json) AS services
      FROM business_locations l JOIN businesses b ON b.id = l.business_id LEFT JOIN services s ON s.location_id = l.id
      WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND l.id = ${outletId}::uuid GROUP BY l.id
    `);
    if (!result.rows.length) return error(404);
    return Response.json({ services: result.rows[0].services }, { headers });
  } catch { return error(500); }
}

export async function POST(request: Request, { params }: Context) {
  if (!authOrigins.some(origin => hasTrustedOrigin(request, origin))) return error(403);
  const { id, outletId } = await params;
  if (!uuid.test(id) || !uuid.test(outletId)) return error(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const service = await readService(request);
    if (!service) return error(400);
    const result = await executeVerifiedBusinessMutation<{ id: string }>(id, user, sql`
      INSERT INTO services (location_id, name, description, price, duration_minutes)
      SELECT l.id, ${service.name}, ${service.description || null}, ${service.price}::numeric, ${service.durationMinutes}
      FROM business_locations l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
      WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid AND u.email_verified = true AND b.status = 'ACTIVE'
        AND l.id = ${outletId}::uuid AND l.status = 'ACTIVE'
        AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED'))
        AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
        AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED'))
      RETURNING id
    `);
    if (!result.rows.length) return error(403);
    return Response.json({ service: result.rows[0] }, { status: 201, headers });
  } catch { return error(500); }
}
