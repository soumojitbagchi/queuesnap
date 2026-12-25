import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

type VerifiedSession = { userId: string; sessionId: string; email?: string };
type QueueProof = { userId: string | null; sessionId: string | null; guestId: string | null };

// A separate statement after the business lock takes a fresh READ COMMITTED
// snapshot. Row locks keep password reset/sign-out and verification changes
// from invalidating the authorization until the mutation has committed.
function verifiedSessionGuard(actor: VerifiedSession) {
  return sql`WITH current_session AS (
    SELECT s.id FROM auth_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ${actor.sessionId}::uuid AND s.user_id = ${actor.userId}::uuid
      AND s.expires_at > clock_timestamp() AND u.email_verified
      AND (${actor.email ?? null}::text IS NULL OR lower(u.email) = lower(${actor.email ?? null}::text))
    FOR SHARE OF s, u
  ) SELECT 1 / count(*)::integer FROM current_session`;
}

function queueSessionGuard(access: QueueProof) {
  return sql`WITH valid_user AS (
    SELECT s.id FROM auth_sessions s WHERE s.id = ${access.sessionId}::uuid
      AND s.user_id = ${access.userId}::uuid AND s.expires_at > clock_timestamp() FOR SHARE OF s
  ), valid_guest AS (
    SELECT g.id FROM guest_queue_sessions g WHERE g.id = ${access.guestId}::uuid
      AND g.expires_at > clock_timestamp() FOR SHARE OF g
  ) SELECT 1 / ((CASE WHEN ${access.userId}::uuid IS NULL THEN 1 ELSE (SELECT count(*) FROM valid_user) END)
    * (CASE WHEN ${access.guestId}::uuid IS NULL THEN 1 ELSE (SELECT count(*) FROM valid_guest) END)
    * (CASE WHEN ${access.userId}::uuid IS NULL AND ${access.guestId}::uuid IS NULL THEN 0 ELSE 1 END))::integer`;
}

export async function executeVerifiedBusinessMutation<T extends Record<string, unknown>>(businessId: string, actor: VerifiedSession, mutation: SQL) {
  const [, , , result] = await db.batch([
    db.execute(sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`),
    db.execute(sql`SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR NO KEY UPDATE`),
    db.execute(verifiedSessionGuard(actor)),
    db.execute<T>(mutation),
  ]);
  return result;
}

// Every competing writer must use this lock; the mutation must authorize and audit itself.
export async function executeBusinessMutation<T extends Record<string, unknown>>(businessId: string, mutation: SQL) {
  const [, , result] = await db.batch([
    db.execute(sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`),
    db.execute(sql`SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR NO KEY UPDATE`),
    db.execute<T>(mutation),
  ]);
  return result;
}

// Lock through the immutable outlet relationship before taking a fresh statement
// snapshot. The mutation still has to check its own target and authorization.
export async function executeOutletMutation<T extends Record<string, unknown>>(outletId: string, access: QueueProof, mutation: SQL) {
  const [, , , result] = await db.batch([
    db.execute(sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`),
    db.execute(sql`SELECT b.id FROM businesses b JOIN business_locations l ON l.business_id = b.id WHERE l.id = ${outletId}::uuid FOR NO KEY UPDATE OF b`),
    db.execute(queueSessionGuard(access)),
    db.execute<T>(mutation),
  ]);
  return result;
}

export async function executeTicketMutation<T extends Record<string, unknown>>(ticketId: string, access: QueueProof, mutation: SQL) {
  const [, , , result] = await db.batch([
    db.execute(sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`),
    db.execute(sql`SELECT b.id FROM businesses b JOIN business_locations l ON l.business_id = b.id JOIN queue_tickets t ON t.location_id = l.id WHERE t.id = ${ticketId}::uuid FOR NO KEY UPDATE OF b`),
    db.execute(queueSessionGuard(access)),
    db.execute<T>(mutation),
  ]);
  return result;
}

export async function executeReviewMutation<T extends Record<string, unknown>>(reviewId: string, actor: VerifiedSession, mutation: SQL) {
  const [, , , result] = await db.batch([
    db.execute(sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`),
    db.execute(sql`SELECT b.id FROM verifications v LEFT JOIN business_locations l ON l.id = v.location_id JOIN businesses b ON b.id = COALESCE(v.business_id, l.business_id) WHERE v.id = ${reviewId}::uuid FOR NO KEY UPDATE OF b`),
    db.execute(verifiedSessionGuard(actor)),
    db.execute<T>(mutation),
  ]);
  return result;
}
