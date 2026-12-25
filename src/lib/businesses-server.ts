import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { canManageBusiness } from "@/lib/business-authorization";

type VerificationStatus = "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";
export type BusinessSummary = {
  id: string;
  name: string;
  status: "ACTIVE" | "INACTIVE";
  verificationStatus: VerificationStatus | null;
};

// Session data may be cached or out of date. Always read verification from users.
export async function getVerifiedBusinessUser(headers: Headers) {
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true },
  });
  if (!session?.user?.id || !session.session?.id) return { kind: "unauthenticated" as const };

  const [user] = await db.select({ id: users.id }).from(users).where(
    and(eq(users.id, session.user.id), eq(users.emailVerified, true)),
  ).limit(1);
  if (!user) return { kind: "unverified" as const };
  return { kind: "verified" as const, userId: user.id, sessionId: session.session.id };
}

export async function listOwnedBusinesses(userId: string): Promise<BusinessSummary[]> {
  const result = await db.execute<BusinessSummary>(sql`
    SELECT b.id, b.name, b.status,
      CASE WHEN count(v.id) = 1 THEN min(v.status::text) ELSE NULL END AS "verificationStatus"
    FROM businesses b
    LEFT JOIN verifications v ON v.business_id = b.id AND v.type = 'BUSINESS'
    WHERE b.owner_id = ${userId}
    GROUP BY b.id, b.name, b.status, b.created_at
    ORDER BY b.created_at DESC, b.id
  `);
  return result.rows;
}

// A single data-modifying CTE is atomic on Neon HTTP; it also rechecks email
// verification in the same statement that creates the business.
export async function createOwnedBusiness(userId: string, name: string): Promise<BusinessSummary | null> {
  const result = await db.execute<BusinessSummary>(sql`
    WITH new_business AS (
      INSERT INTO businesses (owner_id, name)
      SELECT id, ${name} FROM users WHERE id = ${userId} AND email_verified = true
      RETURNING id, name, status, owner_id
    ), new_verification AS (
      INSERT INTO verifications (type, business_id, status, submitted_by)
      SELECT 'BUSINESS', id, 'PENDING', owner_id FROM new_business
      RETURNING business_id, status
    )
    SELECT b.id, b.name, b.status, v.status AS "verificationStatus"
    FROM new_business b JOIN new_verification v ON v.business_id = b.id
  `);
  return result.rows[0] ?? null;
}

// Use this at every business management boundary, not a client-provided status.
// Missing or duplicate reviews, inactive businesses and unverified users deny access.
export async function getApprovedOwnedBusiness(headers: Headers, businessId: string): Promise<BusinessSummary | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(businessId)) return null;
  const user = await getVerifiedBusinessUser(headers);
  if (user.kind !== "verified") return null;
  const result = await db.execute<{
    id: string;
    name: string;
    status: "ACTIVE" | "INACTIVE";
    ownerId: string;
    verificationStatus: VerificationStatus | null;
  }>(sql`
    SELECT b.id, b.name, b.status, b.owner_id AS "ownerId", v.status AS "verificationStatus"
    FROM businesses b
    LEFT JOIN verifications v ON v.business_id = b.id AND v.type = 'BUSINESS'
    WHERE b.id = ${businessId} AND b.owner_id = ${user.userId}
  `);
  const business = result.rows[0];
  if (!business || !canManageBusiness(user, {
    ownerId: business.ownerId,
    status: business.status,
    verificationStatuses: result.rows.map((row) => row.verificationStatus),
  })) return null;
  return { id: business.id, name: business.name, status: business.status, verificationStatus: "APPROVED" };
}
