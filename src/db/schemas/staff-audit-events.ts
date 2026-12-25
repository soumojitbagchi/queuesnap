import { foreignKey, index, jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { businesses } from "./businesses";
import { businessLocations } from "./locations";
import { users } from "./users";

// Append-only semantics and token/PII exclusion must also be enforced by writers and database privileges.
export const staffAuditEvents = pgTable("staff_audit_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  locationId: uuid("location_id"),
  actorUserId: uuid("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 100 }).notNull(),
  targetType: varchar("target_type", { length: 50 }).notNull(),
  targetId: uuid("target_id").notNull(),
  beforeData: jsonb("before_data"),
  afterData: jsonb("after_data"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  foreignKey({ name: "staff_audit_events_location_business_fk", columns: [table.locationId, table.businessId], foreignColumns: [businessLocations.id, businessLocations.businessId] }).onDelete("restrict"),
  index("staff_audit_events_business_time_idx").on(table.businessId, table.createdAt, table.id),
  index("staff_audit_events_location_time_idx").on(table.locationId, table.createdAt, table.id),
]);
