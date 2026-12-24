import { sql } from "drizzle-orm";
import { db } from "@/db";
import { qrHoursJoin, qrOutletEligible, qrWithinHours } from "@/lib/outlet-qr-server";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const unavailable = () => new Response(null, { status: 303, headers: { ...headers, Location: new URL('/qr-unavailable', request.url).toString() } });
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return unavailable();
  try {
    const result = await db.execute<{ id: string }>(sql`SELECT l.id FROM outlet_qr_codes q JOIN business_locations l ON l.id = q.location_id JOIN businesses b ON b.id = l.business_id ${qrHoursJoin}
      WHERE q.token = ${token} AND q.is_active AND q.revoked_at IS NULL AND q.expires_at > now() AND ${qrOutletEligible} AND ${qrWithinHours} LIMIT 1`);
    if (!result.rows[0]) return unavailable();
    return new Response(null, { status: 303, headers: { ...headers, Location: new URL(`/customer/outlet/${result.rows[0].id}`, request.url).toString() } });
  } catch { return new Response("QR code temporarily unavailable. Please try again.", { status: 503, headers }); }
}
