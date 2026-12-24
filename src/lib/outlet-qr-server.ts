import "server-only";
import { sql } from "drizzle-orm";

// The exception for the local calendar date replaces regular hours completely.
// Overnight hours are deliberately unsupported until the hours editor defines them.
export const qrHoursJoin = sql`
  CROSS JOIN LATERAL (SELECT now() AT TIME ZONE l.timezone AS local_now) clock
  LEFT JOIN business_operating_hours h ON h.location_id = l.id AND h.day_of_week = extract(dow FROM clock.local_now)::int
  LEFT JOIN operating_hours_exceptions e ON e.location_id = l.id AND e.date = clock.local_now::date
  CROSS JOIN LATERAL (SELECT CASE WHEN e.id IS NOT NULL THEN e.is_closed ELSE h.is_closed END AS closed,
    CASE WHEN e.id IS NOT NULL THEN e.opening_time ELSE h.opening_time END AS opening,
    CASE WHEN e.id IS NOT NULL THEN e.closing_time ELSE h.closing_time END AS closing) hours
`;
export const qrWithinHours = sql`hours.closed = false AND hours.opening IS NOT NULL AND hours.closing > hours.opening
  AND clock.local_now::time >= hours.opening AND clock.local_now::time < hours.closing`;
export const qrOutletEligible = sql`l.status = 'ACTIVE' AND b.status = 'ACTIVE'
  AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
  AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
  AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
  AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
  AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')`;
export const qrCanManage = (userId: string) => sql`(b.owner_id = ${userId}::uuid
  OR EXISTS (SELECT 1 FROM outlet_access oa WHERE oa.location_id = l.id AND oa.user_id = ${userId}::uuid AND oa.revoked_at IS NULL AND oa.role IN ('MANAGER', 'STAFF'))
  OR EXISTS (SELECT 1 FROM staff st JOIN staff_locations sl ON sl.staff_id = st.id WHERE st.user_id = ${userId}::uuid AND st.is_active AND st.business_id = b.id AND sl.location_id = l.id))`;
