import { executeReviewMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { getReviewer } from "@/lib/reviewer-server";
import { queueUuid, trustedQueueRequest } from "@/lib/queue-server";
import { sendReviewDecisionEmail } from "@/lib/mail";
import { authOrigins } from "@/lib/auth";

const headers = { "Cache-Control": "no-store" };
const error = (status: number, message = "Request could not be completed.") => Response.json({ error: message }, { status, headers });
export async function GET(request: Request) {
  try {
    const reviewer = await getReviewer(request.headers); if (!reviewer) return error(403);
    const result = await db.execute(sql`
      SELECT v.id, v.type, v.status, s.state, s.details, s.submitted_at AS "submittedAt", (s.photo IS NOT NULL) AS "hasPhoto", (s.document IS NOT NULL) AS "hasDocument",
        b.name AS "businessName", u.email AS "ownerEmail", l.name AS "outletName", l.address, l.city, l.state AS region, l.postal_code AS "postalCode", l.country_code AS "countryCode", l.latitude, l.longitude, l.phone AS "outletPhone"
      FROM verification_submissions s JOIN verifications v ON v.id = s.verification_id
      LEFT JOIN business_locations l ON l.id = v.location_id JOIN businesses b ON b.id = COALESCE(v.business_id, l.business_id)
      JOIN users u ON u.id = b.owner_id WHERE s.state = 'SUBMITTED' ORDER BY s.submitted_at, v.id LIMIT 100
    `);
    return Response.json({ reviews: result.rows }, { headers });
  } catch { return error(500); }
}
export async function PATCH(request: Request) {
  if (!trustedQueueRequest(request)) return error(403);
  try {
    const reviewer = await getReviewer(request.headers); if (!reviewer) return error(403);
    if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("content-type") ?? "") || !request.body) return error(400);
    const reader = request.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 4096) { await reader.cancel(); return error(400); } chunks.push(value); }
    let body: Record<string, unknown>;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return error(400); }
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(k => !["id", "action", "note"].includes(k)) || typeof body.id !== "string" || !queueUuid.test(body.id) || typeof body.action !== "string" || !["APPROVED", "REJECTED", "MORE_INFO"].includes(body.action) || typeof body.note !== "string") return error(400);
    const note = body.note.trim(), action = body.action;
    if ((action !== "APPROVED" && !note) || [...note].length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(note)) return error(400, "Provide a reason of up to 1000 characters.");
    const state = action === "MORE_INFO" ? "UNDER_REVIEW" : action;
    const result = await executeReviewMutation<{ email: string; businessId: string }>(body.id, { userId: reviewer.id, sessionId: reviewer.sessionId, email: reviewer.email }, sql`
      WITH changed AS (
        UPDATE verifications v SET status = ${state}::verification_status, reviewed_by = ${reviewer.id}::uuid, reviewed_at = now(), review_note = ${note || null}
        WHERE v.id = ${body.id}::uuid AND v.status = 'PENDING' AND EXISTS (SELECT 1 FROM verification_submissions s WHERE s.verification_id = v.id AND s.state = 'SUBMITTED')
        RETURNING v.id, v.business_id, v.location_id
      ), saved AS (
        UPDATE verification_submissions s SET state = ${action} FROM changed c WHERE s.verification_id = c.id RETURNING s.verification_id
      ), event AS (
        INSERT INTO verification_events (verification_id, actor_id, action, note) SELECT verification_id, ${reviewer.id}::uuid, ${action}, ${note || null} FROM saved RETURNING verification_id
      ) SELECT u.email, b.id::text AS "businessId" FROM event e JOIN changed c ON c.id = e.verification_id LEFT JOIN business_locations l ON l.id = c.location_id JOIN businesses b ON b.id = COALESCE(c.business_id, l.business_id) JOIN users u ON u.id = b.owner_id
    `);
    const row = result.rows[0]; if (!row) return error(409, "This review has already changed. Refresh the list.");
    const base = authOrigins[0];
    if (base) after(async () => { try { await sendReviewDecisionEmail(row.email, new URL(`/business/${row.businessId}`, base).toString()); } catch { console.error("Review notification email could not be sent."); } });
    return Response.json({ ok: true }, { headers });
  } catch { return error(500); }
}
