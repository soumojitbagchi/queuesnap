import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, time, timestamp, uuid } from "drizzle-orm/pg-core";

import { staffLocations } from "./staff";

// Times are outlet-local wall times; these records never control live availability.
export const staffWeeklyShifts = pgTable("staff_weekly_shifts", {
  id: uuid("id").defaultRandom().primaryKey(),
  assignmentId: uuid("assignment_id").notNull().references(() => staffLocations.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  endsNextDay: boolean("ends_next_day").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  index("staff_weekly_shifts_assignment_day_idx").on(table.assignmentId, table.dayOfWeek),
  check("staff_weekly_shifts_day_check", sql`${table.dayOfWeek} between 0 and 6`),
  check("staff_weekly_shifts_time_check", sql`${table.startTime} < time '24:00' and ${table.endTime} < time '24:00' and ((${table.endsNextDay} = false and ${table.endTime} > ${table.startTime}) or (${table.endsNextDay} = true and ${table.endTime} <= ${table.startTime}))`),
]);

// A date may have multiple replacement shifts, or one all-day unavailable entry.
export const staffScheduleExceptions = pgTable("staff_schedule_exceptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  assignmentId: uuid("assignment_id").notNull().references(() => staffLocations.id, { onDelete: "cascade" }),
  exceptionDate: date("exception_date").notNull(),
  isUnavailable: boolean("is_unavailable").default(false).notNull(),
  startTime: time("start_time"),
  endTime: time("end_time"),
  endsNextDay: boolean("ends_next_day").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  index("staff_schedule_exceptions_assignment_date_idx").on(table.assignmentId, table.exceptionDate),
  check("staff_schedule_exceptions_time_check", sql`(${table.isUnavailable} and ${table.startTime} is null and ${table.endTime} is null and not ${table.endsNextDay}) or (not ${table.isUnavailable} and ${table.startTime} is not null and ${table.endTime} is not null and ${table.startTime} < time '24:00' and ${table.endTime} < time '24:00' and ((not ${table.endsNextDay} and ${table.endTime} > ${table.startTime}) or (${table.endsNextDay} and ${table.endTime} <= ${table.startTime})))`),
]);
