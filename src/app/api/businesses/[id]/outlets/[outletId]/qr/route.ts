import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { qrCanManage, qrHoursJoin, qrOutletEligible, qrWithinHours } from "@/lib/outlet-qr-server";
import { queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string; outletId: string }> };
async function authorize(request: Request, context: Context) {
  const { id, outletId } = await context.params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return null;
  const user = await getVerifiedBusinessUser(request.headers);
  if (user.kind !== "verified") return null;
  return { id, outletId, userId: user.userId };
}
export async function GET(request: Request, context: Context) {
  try {
    const a = await authorize(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const result = await db.execute(sql`SELECT l.name, l.timezone,
      CASE WHEN ${qrOutletEligible} AND ${qrWithinHours} THEN true ELSE false END AS "canGenerate",
      CASE WHEN ${qrOutletEligible} AND ${qrWithinHours} AND q.is_active AND q.revoked_at IS NULL AND q.expires_at > now() THEN q.token ELSE NULL END AS token,
      CASE WHEN ${qrOutletEligible} AND ${qrWithinHours} AND q.is_active AND q.revoked_at IS NULL AND q.expires_at > now() THEN q.expires_at ELSE NULL END AS "expiresAt"
      FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
      LEFT JOIN outlet_qr_codes q ON q.location_id = l.id AND q.is_active AND q.revoked_at IS NULL
      WHERE b.id = ${a.id}::uuid AND l.id = ${a.outletId}::uuid AND ${qrCanManage(a.userId)} LIMIT 1`);
    return result.rows[0] ? Response.json({ qr: result.rows[0] }, { headers: queueHeaders }) : queueError(404, "Outlet unavailable.");
  } catch { return queueError(503, "QR code could not be loaded."); }
}
export async function POST(request: Request, context: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  try {
    const a = await authorize(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const token = randomBytes(32).toString("base64url");
    const result = await db.execute(sql`INSERT INTO outlet_qr_codes (location_id,token,created_at,expires_at,is_active,revoked_at)
      SELECT l.id, ${token}, now(), (clock.local_now::date + hours.closing) AT TIME ZONE l.timezone, true, NULL
      FROM business_locations l JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
      WHERE b.id = ${a.id}::uuid AND l.id = ${a.outletId}::uuid AND ${qrCanManage(a.userId)} AND ${qrOutletEligible} AND ${qrWithinHours}
      ON CONFLICT (location_id) WHERE is_active AND revoked_at IS NULL
      DO UPDATE SET token = EXCLUDED.token, created_at = EXCLUDED.created_at, expires_at = EXCLUDED.expires_at, revoked_at = NULL
      RETURNING token, expires_at AS "expiresAt"`);
    return result.rows[0] ? Response.json({ qr: result.rows[0] }, { headers: queueHeaders }) : queueError(409, "QR codes can be created only during today's configured hours for an approved, active outlet. Same-day hours are required.");
  } catch { return queueError(503, "QR code could not be created. Please try again."); }
}
export async function DELETE(request: Request, context: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  try {
    const a = await authorize(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const result = await db.execute(sql`UPDATE outlet_qr_codes q SET is_active = false, revoked_at = now()
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE q.location_id = l.id AND q.is_active AND q.revoked_at IS NULL AND l.id = ${a.outletId}::uuid AND b.id = ${a.id}::uuid AND ${qrCanManage(a.userId)} RETURNING q.id`);
    return result.rows.length ? Response.json({ revoked: true }, { headers: queueHeaders }) : queueError(404, "No active QR code was found.");
  } catch { return queueError(503, "QR code could not be cancelled."); }
}
