import { executeVerifiedBusinessMutation } from "@/lib/business-mutation-lock";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { readVerificationSubmission } from "@/lib/verification-request";
import { allowVerificationSubmission } from "@/lib/reviewer-server";
import { queueUuid, trustedQueueRequest } from "@/lib/queue-server";

const headers = { "Cache-Control": "no-store" };
const error = (status: number, message = "Request could not be completed.") => Response.json({ error: message }, { status, headers });

async function target(request: Request) {
  const url = new URL(request.url), business = url.searchParams.get("business"), outlet = url.searchParams.get("outlet");
  if (!business || !queueUuid.test(business) || (outlet && !queueUuid.test(outlet))) return null;
  return { business, outlet, kind: outlet ? "outlet" as const : "business" as const };
}

export async function GET(request: Request) {
  const t = await target(request); if (!t) return error(400);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute(sql`
      SELECT v.id, v.status, v.review_note AS "reviewNote", s.state, s.details, (s.photo IS NOT NULL) AS "hasPhoto", (s.document IS NOT NULL) AS "hasDocument",
        b.name AS "businessName", u.email, u.name AS "ownerName", u.phone AS "ownerPhone", l.name AS "outletName", l.address, l.city, l.state AS region, l.postal_code AS "postalCode", l.country_code AS "countryCode", l.latitude, l.longitude, l.phone AS "outletPhone"
      FROM businesses b JOIN users u ON u.id = b.owner_id
      LEFT JOIN business_locations l ON l.business_id = b.id AND l.id = ${t.outlet}::uuid
      JOIN verifications v ON ((${t.outlet}::uuid IS NULL AND v.business_id = b.id AND v.type = 'BUSINESS') OR (l.id IS NOT NULL AND v.location_id = l.id AND v.type = 'OUTLET'))
      LEFT JOIN verification_submissions s ON s.verification_id = v.id
      WHERE b.id = ${t.business}::uuid AND b.owner_id = ${user.userId}::uuid AND b.status = 'ACTIVE'
    `);
    if (result.rows.length !== 1) return error(404);
    return Response.json({ verification: result.rows[0] }, { headers });
  } catch { return error(500); }
}

export async function POST(request: Request) {
  if (!trustedQueueRequest(request)) return error(403);
  const t = await target(request); if (!t) return error(400);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    if (!await allowVerificationSubmission(user.userId)) return error(429, "Too many submissions. Please try later.");
    // Check ownership before parsing a potentially large upload.
    const access = await db.execute(sql`SELECT b.id FROM businesses b LEFT JOIN business_locations l ON l.business_id = b.id AND l.id = ${t.outlet}::uuid WHERE b.id = ${t.business}::uuid AND b.owner_id = ${user.userId}::uuid AND b.status = 'ACTIVE' AND (${t.outlet}::uuid IS NULL OR l.id IS NOT NULL)`);
    if (!access.rows.length) return error(404);
    const data = await readVerificationSubmission(request, t.kind);
    if (!data) return error(400, "Check the required fields and upload a JPEG, PNG or WebP photo (maximum 2 MB). Documents may also be PDF, maximum 2 MB.");
    const details = JSON.stringify(data.details);
    const result = await executeVerifiedBusinessMutation(t.business, user, sql`
      WITH eligible AS (
        UPDATE verifications v SET status = 'PENDING', submitted_at = now(), submitted_by = ${user.userId}::uuid, reviewed_at = NULL, reviewed_by = NULL, review_note = NULL
        FROM businesses b LEFT JOIN business_locations l ON l.business_id = b.id AND l.id = ${t.outlet}::uuid
        WHERE b.id = ${t.business}::uuid AND b.owner_id = ${user.userId}::uuid AND b.status = 'ACTIVE'
          AND ((${t.outlet}::uuid IS NULL AND v.business_id = b.id AND v.type = 'BUSINESS') OR (l.id IS NOT NULL AND v.location_id = l.id AND v.type = 'OUTLET'))
          AND v.status <> 'APPROVED' AND (NOT EXISTS (SELECT 1 FROM verification_submissions old WHERE old.verification_id = v.id) OR EXISTS (SELECT 1 FROM verification_submissions old WHERE old.verification_id = v.id AND old.state IN ('MORE_INFO', 'REJECTED')))
        RETURNING v.id
      ), saved AS (
        INSERT INTO verification_submissions (verification_id, details, state, photo, photo_type, document, document_type, submitted_at)
        SELECT id, ${details}::jsonb, 'SUBMITTED', ${data.photo.data}, ${data.photo.type}, ${data.document.data}, ${data.document.type}, now() FROM eligible
        ON CONFLICT (verification_id) DO UPDATE SET details = EXCLUDED.details, state = 'SUBMITTED', photo = EXCLUDED.photo, photo_type = EXCLUDED.photo_type, document = EXCLUDED.document, document_type = EXCLUDED.document_type, submitted_at = now()
        RETURNING verification_id
      ), event AS (
        INSERT INTO verification_events (verification_id, actor_id, action) SELECT verification_id, ${user.userId}::uuid, 'SUBMITTED' FROM saved RETURNING verification_id
      ) SELECT verification_id FROM event
    `);
    if (!result.rows.length) return error(409, "This request is already submitted or approved. Refresh to see its status.");
    return Response.json({ ok: true }, { status: 201, headers });
  } catch { return error(500); }
}
