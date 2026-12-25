import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getVerifiedBusinessUser } from "@/lib/businesses-server";

// This server-only allowlist is managed by the operator, never by sign-up or a request body.
export async function getReviewer(headers: Headers) {
  const actor = await getVerifiedBusinessUser(headers);
  if (actor.kind !== "verified") return null;
  const allowed = (process.env.VERIFICATION_REVIEWER_EMAILS ?? "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) return null;
  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(and(eq(users.id, actor.userId), eq(users.emailVerified, true))).limit(1);
  return user && allowed.includes(user.email.toLowerCase()) ? { ...user, sessionId: actor.sessionId } : null;
}
export async function allowVerificationSubmission(userId: string) {
  const now = Date.now();
  const key = `verification-submit:${userId}`;
  const result = await db.execute<{ count: number }>(sql`INSERT INTO auth_rate_limits (key, count, last_request) VALUES (${key}, 1, ${now}) ON CONFLICT (key) DO UPDATE SET count = CASE WHEN auth_rate_limits.last_request < ${now - 3600000} THEN 1 ELSE auth_rate_limits.count + 1 END, last_request = CASE WHEN auth_rate_limits.last_request < ${now - 3600000} THEN ${now} ELSE auth_rate_limits.last_request END RETURNING count`);
  return Number(result.rows[0]?.count) <= 20;
}
