import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { auth, authOrigins } from "@/lib/auth";
import { hasTrustedOrigin } from "@/lib/business-request";

export const queueHeaders = { "Cache-Control": "no-store" };
export const queueUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const guestCookieName = "xflow_queue_guest";
export const queueError = (status: number, message = "Request could not be completed.") => Response.json({ error: message }, { status, headers: queueHeaders });
export const trustedQueueRequest = (request: Request) => authOrigins.some(origin => hasTrustedOrigin(request, origin));
export const newGuestToken = () => randomBytes(32).toString("base64url");
export const guestTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export function guestTokenFromHeaders(headers: Headers) {
  const value = headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${guestCookieName}=`))?.slice(guestCookieName.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
export async function getQueueAccess(headers: Headers) {
  const authSession = await auth.api.getSession({ headers, query: { disableCookieCache: true } });
  const sessionId = authSession?.session?.id && queueUuid.test(authSession.session.id) ? authSession.session.id : null;
  const userId = sessionId && authSession?.user?.id && queueUuid.test(authSession.user.id) ? authSession.user.id : null;
  const token = guestTokenFromHeaders(headers);
  const result = token ? await db.execute<{ id: string }>(sql`SELECT id FROM guest_queue_sessions WHERE token_hash = ${guestTokenHash(token)} AND expires_at > now() LIMIT 1`) : null;
  const guestId = result?.rows[0]?.id ?? null;
  return userId || guestId ? { userId, sessionId: userId ? sessionId : null, guestId } : null;
}
export async function getQueueActor(headers: Headers) {
  const access = await getQueueAccess(headers);
  if (access?.userId && access.sessionId) return { kind: "user" as const, id: access.userId, sessionId: access.sessionId };
  return access?.guestId ? { kind: "guest" as const, id: access.guestId } : null;
}

// A configured proxy must overwrite the chosen header. Otherwise use a shared bucket.
export async function allowQueueRequest(request: Request, action: "session" | "join" | "cancel") {
  const header = process.env.AUTH_TRUSTED_IP_HEADER;
  const raw = header ? request.headers.get(header)?.split(",")[0].trim() : undefined;
  const client = raw && isIP(raw) ? createHmac("sha256", process.env.BETTER_AUTH_SECRET!).update(`queue-ip:${raw}`).digest("hex") : "shared";
  const key = `queue:${action}:${client}`;
  const now = Date.now();
  const max = action === "session" ? 120 : 300;
  const result = await db.execute<{ count: number }>(sql`
    INSERT INTO auth_rate_limits (key, count, last_request) VALUES (${key}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN auth_rate_limits.last_request < ${now - 60000} THEN 1 ELSE auth_rate_limits.count + 1 END,
      last_request = CASE WHEN auth_rate_limits.last_request < ${now - 60000} THEN ${now} ELSE auth_rate_limits.last_request END
    RETURNING count
  `);
  return Number(result.rows[0]?.count) <= max;
}
