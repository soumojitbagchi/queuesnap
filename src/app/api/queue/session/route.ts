import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { allowQueueRequest, getQueueActor, guestCookieName, guestTokenHash, newGuestToken, queueError, queueHeaders, trustedQueueRequest } from "@/lib/queue-server";

export async function POST(request: Request) {
  if (!trustedQueueRequest(request)) return queueError(403);
  try {
    if (!await allowQueueRequest(request, "session")) return queueError(429, "Too many requests. Please try again later.");
    const actor = await getQueueActor(request.headers);
    if (actor) return Response.json({ ready: true }, { headers: queueHeaders });
    const token = newGuestToken();
    await db.execute(sql`INSERT INTO guest_queue_sessions (token_hash, expires_at) VALUES (${guestTokenHash(token)}, now() + interval '30 days')`);
    const jar = await cookies();
    jar.set(guestCookieName, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" || new URL(request.url).protocol === "https:", path: "/", maxAge: 30 * 24 * 60 * 60 });
    return Response.json({ ready: true }, { headers: queueHeaders });
  } catch { return queueError(503, "Could not start a guest session. Please try again."); }
}
