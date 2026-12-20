import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";

const headers = { "Cache-Control": "no-store" };
const error = (status: number) => Response.json({ error: "Request could not be completed" }, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.test(id)) return error(404);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute<{ id: string; name: string; status: string; verificationStatus: string | null }>(sql`
      SELECT b.id, b.name, b.status,
        CASE WHEN count(v.id) = 1 THEN min(v.status::text) ELSE NULL END AS "verificationStatus"
      FROM businesses b LEFT JOIN verifications v ON v.business_id = b.id AND v.type = 'BUSINESS'
      WHERE b.id = ${id}::uuid AND b.owner_id = ${user.userId}::uuid
      GROUP BY b.id, b.name, b.status
    `);
    if (!result.rows[0]) return error(404);
    return Response.json({ business: result.rows[0] }, { headers });
  } catch { return error(500); }
}
