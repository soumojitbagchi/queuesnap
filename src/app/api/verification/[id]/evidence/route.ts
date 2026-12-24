import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { getReviewer } from "@/lib/reviewer-server";
import { queueUuid } from "@/lib/queue-server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, kind = new URL(request.url).searchParams.get("kind");
  if (!queueUuid.test(id) || (kind !== "photo" && kind !== "document")) return new Response(null, { status: 404 });
  try {
    const actor = await getVerifiedBusinessUser(request.headers);
    if (actor.kind !== "verified") return new Response(null, { status: 401 });
    const reviewer = await getReviewer(request.headers);
    const result = await db.execute<{ data: string | null; type: string | null }>(sql`
      SELECT CASE WHEN ${kind} = 'photo' THEN s.photo ELSE s.document END AS data, CASE WHEN ${kind} = 'photo' THEN s.photo_type ELSE s.document_type END AS type
      FROM verification_submissions s JOIN verifications v ON v.id = s.verification_id
      LEFT JOIN business_locations l ON l.id = v.location_id
      JOIN businesses b ON b.id = COALESCE(v.business_id, l.business_id)
      WHERE v.id = ${id}::uuid AND (b.owner_id = ${actor.userId}::uuid OR ${Boolean(reviewer)})
    `);
    const row = result.rows[0];
    if (!row?.data || !row.type) return new Response(null, { status: 404 });
    return new Response(Buffer.from(row.data, "base64"), { headers: { "Content-Type": row.type, "Content-Disposition": `attachment; filename="verification-${kind}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch { return new Response(null, { status: 500 }); }
}
