import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  uniqueIndex,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { businessLocations } from "./locations";

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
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
    index("services_location_id_idx").on(table.locationId),
    uniqueIndex("services_id_location_unique").on(table.id, table.locationId),
    check("services_price_nonnegative_check", sql`${table.price} >= 0`),
    check(
      "services_duration_positive_check",
      sql`${table.durationMinutes} > 0`,
    ),
  ],
);
