import "server-only";
import { sql, type SQL } from "drizzle-orm";

// Build connected opening intervals in outlet-local time. A closed following day
// truncates a preceding overnight interval at midnight. The bounded horizon keeps
// a continuously open schedule from issuing an indefinitely valid QR code.
export const hoursJoinAt = (instant: SQL) => sql`
  CROSS JOIN LATERAL (SELECT ${instant} AT TIME ZONE l.timezone AS local_now) clock
  CROSS JOIN LATERAL (
    WITH RECURSIVE daily AS (
      SELECT clock.local_now::date + n AS day,
        CASE WHEN e.id IS NOT NULL THEN e.is_closed ELSE h.is_closed END AS closed,
        CASE WHEN e.id IS NOT NULL THEN e.opening_time ELSE h.opening_time END AS opening,
        CASE WHEN e.id IS NOT NULL THEN e.closing_time ELSE h.closing_time END AS closing
      FROM generate_series(-1, 8) n
      LEFT JOIN business_operating_hours h ON h.location_id = l.id AND h.day_of_week = extract(dow FROM (clock.local_now::date + n))::int
      LEFT JOIN operating_hours_exceptions e ON e.location_id = l.id AND e.date = clock.local_now::date + n
    ), intervals AS (
      SELECT d.day + d.opening AS starts,
        CASE WHEN d.closing < d.opening AND COALESCE(next_day.closed, false)
          THEN (d.day + 1)::timestamp
          ELSE d.day + d.closing + CASE WHEN d.closing < d.opening THEN interval '1 day' ELSE interval '0' END END AS ends
      FROM daily d LEFT JOIN daily next_day ON next_day.day = d.day + 1
      WHERE d.closed = false AND d.opening IS NOT NULL AND d.closing IS NOT NULL AND d.opening <> d.closing
    ), connected AS (
      SELECT starts, ends FROM intervals WHERE starts <= clock.local_now AND ends > clock.local_now
      UNION
      SELECT candidate.starts, candidate.ends FROM intervals candidate JOIN connected previous
        ON candidate.starts <= previous.ends AND candidate.ends >= previous.starts
    )
    SELECT max(ends) AS local_end FROM connected
  ) hours
`;
export const qrHoursJoin = hoursJoinAt(sql`now()`);
export const qrWithinHours = sql`hours.local_end IS NOT NULL`;
export const qrOutletEligible = sql`l.status = 'ACTIVE' AND b.status = 'ACTIVE'
  AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
  AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
  AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
  AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
  AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')`;
export const qrCanManage = (userId: string) => sql`(b.owner_id = ${userId}::uuid
  OR EXISTS (SELECT 1 FROM outlet_access oa WHERE oa.location_id = l.id AND oa.user_id = ${userId}::uuid AND oa.revoked_at IS NULL AND oa.role IN ('MANAGER', 'STAFF')))`;
