import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { businessLocations } from "./locations";
import { services } from "./services";
import { staffLocations } from "./staff";
import { users } from "./users";

export const guestQueueSessions = pgTable("guest_queue_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const outletQueues = pgTable("outlet_queues", {
  locationId: uuid("location_id").primaryKey().references(() => businessLocations.id, { onDelete: "cascade" }),
  accepting: boolean("accepting").default(false).notNull(),
  lastNumber: integer("last_number").default(0).notNull(),
  activeCount: integer("active_count").default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [check("outlet_queues_counts_check", sql`${table.lastNumber} >= 0 and ${table.activeCount} >= 0`)]);

export const queueTickets = pgTable("queue_tickets", {
  id: uuid("id").defaultRandom().primaryKey(),
  locationId: uuid("location_id").notNull().references(() => outletQueues.locationId, { onDelete: "restrict" }),
  serviceId: uuid("service_id").notNull(),
  preferredStaffId: uuid("preferred_staff_id"),
  assignedStaffId: uuid("assigned_staff_id"),
  userId: uuid("user_id").references(() => users.id, { onDelete: "restrict" }),
  guestSessionId: uuid("guest_session_id").references(() => guestQueueSessions.id, { onDelete: "restrict" }),
  requestId: uuid("request_id").notNull(),
  number: integer("number").notNull(),
  customerName: varchar("customer_name", { length: 100 }).notNull(),
  customerPhone: varchar("customer_phone", { length: 32 }).notNull(),
  status: varchar("status", { length: 20 }).default("WAITING").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  index("queue_tickets_location_status_idx").on(table.locationId, table.status, table.number),
  uniqueIndex("queue_tickets_location_number_unique").on(table.locationId, table.number),
  uniqueIndex("queue_tickets_guest_request_unique").on(table.guestSessionId, table.requestId).where(sql`${table.guestSessionId} is not null`),
  uniqueIndex("queue_tickets_user_request_unique").on(table.userId, table.requestId).where(sql`${table.userId} is not null`),
  uniqueIndex("queue_tickets_active_staff_unique").on(table.assignedStaffId).where(sql`${table.assignedStaffId} is not null and ${table.status} in ('CALLED', 'IN_PROGRESS')`),
  check("queue_tickets_owner_check", sql`(${table.userId} is null) <> (${table.guestSessionId} is null)`),
  check("queue_tickets_status_check", sql`${table.status} in ('WAITING', 'CALLED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW')`),
  check("queue_tickets_number_check", sql`${table.number} > 0`),
  foreignKey({ name: "queue_tickets_service_location_fk", columns: [table.serviceId, table.locationId], foreignColumns: [services.id, services.locationId] }).onDelete("restrict"),
  foreignKey({ name: "queue_tickets_preferred_staff_location_fk", columns: [table.preferredStaffId, table.locationId], foreignColumns: [staffLocations.staffId, staffLocations.locationId] }).onDelete("restrict"),
  foreignKey({ name: "queue_tickets_assigned_staff_location_fk", columns: [table.assignedStaffId, table.locationId], foreignColumns: [staffLocations.staffId, staffLocations.locationId] }).onDelete("restrict"),
]);
