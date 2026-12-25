import { sql } from "drizzle-orm";
import { check, foreignKey, index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

import { businesses } from "./businesses";
import { outletAccessRoleEnum } from "./enums";
import { businessLocations } from "./locations";
import { staff } from "./staff";
import { users } from "./users";

export const staffInvitations = pgTable("staff_invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  locationId: uuid("location_id").notNull(),
  staffId: uuid("staff_id"),
  email: varchar("email", { length: 320 }).notNull(),
  role: outletAccessRoleEnum("role").notNull(),
  tokenDigest: text("token_digest").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  invitedBy: uuid("invited_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  foreignKey({ name: "staff_invitations_location_business_fk", columns: [table.locationId, table.businessId], foreignColumns: [businessLocations.id, businessLocations.businessId] }).onDelete("restrict"),
  foreignKey({ name: "staff_invitations_staff_business_fk", columns: [table.staffId, table.businessId], foreignColumns: [staff.id, staff.businessId] }).onDelete("restrict"),
  uniqueIndex("staff_invitations_token_digest_unique").on(table.tokenDigest),
  uniqueIndex("staff_invitations_pending_email_location_unique").on(table.locationId, table.email).where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
  index("staff_invitations_business_location_idx").on(table.businessId, table.locationId),
  check("staff_invitations_email_check", sql`${table.email} = lower(trim(${table.email})) and length(${table.email}) > 0`),
  check("staff_invitations_role_check", sql`${table.role}::text in ('MANAGER', 'LEADER', 'STAFF')`),
  check("staff_invitations_expiry_check", sql`${table.expiresAt} > ${table.createdAt}`),
  check("staff_invitations_state_check", sql`(${table.acceptedAt} is null or ${table.revokedAt} is null) and (${table.acceptedAt} is null or ${table.acceptedAt} >= ${table.createdAt}) and (${table.revokedAt} is null or ${table.revokedAt} >= ${table.createdAt})`),
]);
