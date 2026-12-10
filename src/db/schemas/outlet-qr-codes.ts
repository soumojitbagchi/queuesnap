import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { businessLocations } from "./locations";

export const outletQrCodes = pgTable(
  "outlet_qr_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("outlet_qr_codes_location_id_idx").on(table.locationId),
    uniqueIndex("outlet_qr_codes_token_unique").on(table.token),
    uniqueIndex("outlet_qr_codes_active_location_unique")
      .on(table.locationId)
      .where(sql`${table.isActive} and ${table.revokedAt} is null`),
    check(
      "outlet_qr_codes_expiry_time_check",
      sql`${table.expiresAt} is null or ${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "outlet_qr_codes_revocation_time_check",
      sql`${table.revokedAt} is null or ${table.revokedAt} >= ${table.createdAt}`,
    ),
    check(
      "outlet_qr_codes_revoked_inactive_check",
      sql`${table.revokedAt} is null or not ${table.isActive}`,
    ),
  ],
);
