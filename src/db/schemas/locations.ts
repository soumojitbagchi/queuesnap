import { sql } from "drizzle-orm";
import {
  char,
  check,
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { businesses } from "./businesses";
import { entityStatusEnum } from "./enums";

export const businessLocations = pgTable(
  "business_locations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    slug: varchar("slug", { length: 150 }).notNull(),
    address: text("address").notNull(),
    city: varchar("city", { length: 100 }).notNull(),
    state: varchar("state", { length: 100 }).notNull(),
    postalCode: varchar("postal_code", { length: 20 }).notNull(),
    countryCode: char("country_code", { length: 2 }).notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    googlePlaceId: text("google_place_id"),
    timezone: varchar("timezone", { length: 100 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    status: entityStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("business_locations_business_id_idx").on(table.businessId),
    unique("business_locations_id_business_unique").on(table.id, table.businessId),
    uniqueIndex("business_locations_slug_unique").on(table.slug),
    check(
      "business_locations_latitude_range_check",
      sql`${table.latitude} between -90 and 90`,
    ),
    check(
      "business_locations_longitude_range_check",
      sql`${table.longitude} between -180 and 180`,
    ),
  ],
);
