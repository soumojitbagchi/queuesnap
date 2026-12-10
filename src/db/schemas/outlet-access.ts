import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { outletAccessRoleEnum } from "./enums";
import { businessLocations } from "./locations";
import { users } from "./users";

export const outletAccess = pgTable(
  "outlet_access",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    role: outletAccessRoleEnum("role").notNull(),
    grantedBy: uuid("granted_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    grantedAt: timestamp("granted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("outlet_access_location_id_idx").on(table.locationId),
    uniqueIndex("outlet_access_active_user_location_unique")
      .on(table.userId, table.locationId)
      .where(sql`${table.revokedAt} is null`),
    check(
      "outlet_access_revocation_time_check",
      sql`${table.revokedAt} is null or ${table.revokedAt} >= ${table.grantedAt}`,
    ),
  ],
);
