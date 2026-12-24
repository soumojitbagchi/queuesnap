import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";
import { qrCanManage } from "@/lib/outlet-qr-server";
import { queueError, queueHeaders } from "@/lib/queue-server";
export async function GET(request: Request) {
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return queueError(user.kind === "unauthenticated" ? 401 : 403);
    const result = await db.execute(sql`SELECT l.id, l.name, b.id AS "businessId", b.name AS "businessName" FROM business_locations l JOIN businesses b ON b.id = l.business_id
      WHERE b.owner_id <> ${user.userId}::uuid AND ${qrCanManage(user.userId)} ORDER BY b.name, l.name, l.id`);
    return Response.json({ outlets: result.rows }, { headers: queueHeaders });
  } catch { return queueError(503, "Assigned outlets could not be loaded."); }
}
