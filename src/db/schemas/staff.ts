import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { businesses } from "./businesses";
import { staffAvailabilityStatusEnum } from "./enums";
import { businessLocations } from "./locations";
import { users } from "./users";

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    name: varchar("name", { length: 100 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("staff_business_id_idx").on(table.businessId),
    index("staff_user_id_idx").on(table.userId),
    unique("staff_id_business_unique").on(table.id, table.businessId),
    uniqueIndex("staff_business_user_unique").on(table.businessId, table.userId)
      .where(sql`${table.userId} is not null`),
  ],
);

export const staffLocations = pgTable(
  "staff_locations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("staff_locations_staff_location_unique").on(
      table.staffId,
      table.locationId,
    ),
    index("staff_locations_location_id_idx").on(table.locationId),
    foreignKey({
      name: "staff_locations_staff_business_fk",
      columns: [table.staffId, table.businessId],
      foreignColumns: [staff.id, staff.businessId],
    }).onDelete("cascade"),
    foreignKey({
      name: "staff_locations_location_business_fk",
      columns: [table.locationId, table.businessId],
      foreignColumns: [businessLocations.id, businessLocations.businessId],
    }).onDelete("cascade"),
  ],
);

export const staffAvailability = pgTable(
  "staff_availability",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id").notNull(),
    locationId: uuid("location_id").notNull(),
    status: staffAvailabilityStatusEnum("status")
      .default("OFFLINE")
      .notNull(),
    availableFrom: timestamp("available_from", { withTimezone: true })
      .defaultNow()
      .notNull(),
    availableUntil: timestamp("available_until", { withTimezone: true }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("staff_availability_staff_unique").on(table.staffId),
    foreignKey({
      name: "staff_availability_assignment_fk",
      columns: [table.staffId, table.locationId],
      foreignColumns: [staffLocations.staffId, staffLocations.locationId],
    }).onDelete("cascade"),
    check(
      "staff_availability_time_range_check",
      sql`${table.availableUntil} is null or ${table.availableUntil} > ${table.availableFrom}`,
    ),
  ],
);
