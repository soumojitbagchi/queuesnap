import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { businessLocations } from "./locations";
import { users } from "./users";

export const businessSettings = pgTable(
  "business_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    allowGuestUsers: boolean("allow_guest_users").default(true).notNull(),
    allowStaffSelection: boolean("allow_staff_selection")
      .default(true)
      .notNull(),
    gracePeriodMinutes: integer("grace_period_minutes").default(5).notNull(),
    reassignmentTimeoutMinutes: integer("reassignment_timeout_minutes")
      .default(15)
      .notNull(),
    maxGuestEntriesPerDay: integer("max_guest_entries_per_day")
      .default(3)
      .notNull(),
    maxQueueSize: integer("max_queue_size"),
    allowCustomerCancellation: boolean("allow_customer_cancellation")
      .default(true)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("business_settings_owner_id_idx").on(table.ownerId),
    uniqueIndex("business_settings_location_id_unique").on(table.locationId),
    check(
      "business_settings_grace_period_nonnegative_check",
      sql`${table.gracePeriodMinutes} >= 0`,
    ),
    check(
      "business_settings_reassignment_timeout_nonnegative_check",
      sql`${table.reassignmentTimeoutMinutes} >= 0`,
    ),
    check(
      "business_settings_guest_entries_nonnegative_check",
      sql`${table.maxGuestEntriesPerDay} >= 0`,
    ),
    check(
      "business_settings_queue_size_positive_check",
      sql`${table.maxQueueSize} is null or ${table.maxQueueSize} > 0`,
    ),
  ],
);
