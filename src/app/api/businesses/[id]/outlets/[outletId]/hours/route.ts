import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { validateHours } from "@/lib/hours-request";
import { readSmallJson } from "@/lib/outlet-request";
import { queueError, queueHeaders, queueUuid, trustedQueueRequest } from "@/lib/queue-server";

type Context = { params: Promise<{ id: string; outletId: string }> };
async function actor(request: Request, context: Context) {
  const { id, outletId } = await context.params;
  if (!queueUuid.test(id) || !queueUuid.test(outletId)) return null;
  const user = await getVerifiedBusinessUser(request.headers);
  return user.kind === "verified" ? { id, outletId, userId: user.userId, sessionId: user.sessionId } : null;
}

export async function GET(request: Request, context: Context) {
  try {
    const a = await actor(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const result = await db.execute(sql`SELECT l.timezone,
      COALESCE((SELECT json_agg(json_build_object('day', h.day_of_week, 'closed', h.is_closed, 'opening', h.opening_time, 'closing', h.closing_time) ORDER BY h.day_of_week) FROM business_operating_hours h WHERE h.location_id = l.id), '[]'::json) AS weekly,
      COALESCE((SELECT json_agg(json_build_object('date', e.date, 'closed', e.is_closed, 'opening', e.opening_time, 'closing', e.closing_time, 'reason', e.reason) ORDER BY e.date) FROM operating_hours_exceptions e WHERE e.location_id = l.id), '[]'::json) AS exceptions
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE l.id = ${a.outletId}::uuid AND b.id = ${a.id}::uuid AND b.owner_id = ${a.userId}::uuid`);
    return result.rows[0] ? Response.json({ hours: result.rows[0] }, { headers: queueHeaders }) : queueError(404, "Outlet unavailable.");
  } catch { return queueError(503, "Hours could not be loaded."); }
}

export async function PUT(request: Request, context: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  try {
    const a = await actor(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const input = validateHours(await readSmallJson(request));
    if (!input) return queueError(400, "Check the date and times. Opening and closing must differ.");
    const result = input.kind === "weekly" ? await executeVerifiedBusinessMutation(a.id, a, sql`
      INSERT INTO business_operating_hours (location_id, day_of_week, is_closed, opening_time, closing_time)
      SELECT l.id, ${input.day}, ${input.closed}, ${input.opening}::time, ${input.closing}::time
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE l.id = ${a.outletId}::uuid AND b.id = ${a.id}::uuid AND b.owner_id = ${a.userId}::uuid
      ON CONFLICT (location_id, day_of_week) DO UPDATE SET is_closed = excluded.is_closed, opening_time = excluded.opening_time, closing_time = excluded.closing_time, updated_at = now()
      RETURNING id`) : await executeVerifiedBusinessMutation(a.id, a, sql`
      INSERT INTO operating_hours_exceptions (location_id, date, is_closed, opening_time, closing_time, reason)
      SELECT l.id, ${input.date}::date, ${input.closed}, ${input.opening}::time, ${input.closing}::time, ${input.reason || null}
      FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE l.id = ${a.outletId}::uuid AND b.id = ${a.id}::uuid AND b.owner_id = ${a.userId}::uuid
      ON CONFLICT (location_id, date) DO UPDATE SET is_closed = excluded.is_closed, opening_time = excluded.opening_time, closing_time = excluded.closing_time, reason = excluded.reason
      RETURNING id`);
    return result.rows.length ? Response.json({ updated: true }, { headers: queueHeaders }) : queueError(404, "Outlet unavailable.");
  } catch { return queueError(503, "Hours could not be saved."); }
}

export async function DELETE(request: Request, context: Context) {
  if (!trustedQueueRequest(request)) return queueError(403);
  try {
    const a = await actor(request, context); if (!a) return queueError(404, "Outlet unavailable.");
    const value = await readSmallJson(request);
    const date = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).date : null;
    if (!validateHours({ kind: "exception", date, closed: true, opening: null, closing: null })) return queueError(400, "Choose a valid date.");
    const result = await executeVerifiedBusinessMutation(a.id, a, sql`DELETE FROM operating_hours_exceptions e USING business_locations l, businesses b
      WHERE e.location_id = l.id AND b.id = l.business_id AND l.id = ${a.outletId}::uuid AND b.id = ${a.id}::uuid
        AND b.owner_id = ${a.userId}::uuid AND e.date = ${date as string}::date RETURNING e.id`);
    return result.rows.length ? Response.json({ deleted: true }, { headers: queueHeaders }) : queueError(404, "Exception unavailable.");
  } catch { return queueError(503, "Exception could not be removed."); }
}
