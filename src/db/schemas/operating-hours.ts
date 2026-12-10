import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { businessLocations } from "./locations";

export const businessOperatingHours = pgTable(
  "business_operating_hours",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    dayOfWeek: smallint("day_of_week").notNull(),
    openingTime: time("opening_time"),
    closingTime: time("closing_time"),
    isClosed: boolean("is_closed").default(false).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("business_operating_hours_location_day_unique").on(
      table.locationId,
      table.dayOfWeek,
    ),
    check(
      "business_operating_hours_day_range_check",
      sql`${table.dayOfWeek} between 0 and 6`,
    ),
    check(
      "business_operating_hours_times_check",
      sql`(${table.isClosed} and ${table.openingTime} is null and ${table.closingTime} is null)
        or (not ${table.isClosed} and ${table.openingTime} is not null and ${table.closingTime} is not null)`,
    ),
  ],
);

export const operatingHoursExceptions = pgTable(
  "operating_hours_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    isClosed: boolean("is_closed").default(false).notNull(),
    openingTime: time("opening_time"),
    closingTime: time("closing_time"),
    reason: text("reason"),
  },
  (table) => [
    unique("operating_hours_exceptions_location_date_unique").on(
      table.locationId,
      table.date,
    ),
    check(
      "operating_hours_exceptions_times_check",
      sql`(${table.isClosed} and ${table.openingTime} is null and ${table.closingTime} is null)
        or (not ${table.isClosed} and ${table.openingTime} is not null and ${table.closingTime} is not null)`,
    ),
  ],
);
