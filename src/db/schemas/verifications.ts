import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { businesses } from "./businesses";
import { verificationStatusEnum, verificationTypeEnum } from "./enums";
import { businessLocations } from "./locations";
import { users } from "./users";

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: verificationTypeEnum("type").notNull(),
    ownerId: uuid("owner_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    businessId: uuid("business_id").references(() => businesses.id, {
      onDelete: "restrict",
    }),
    locationId: uuid("location_id").references(() => businessLocations.id, {
      onDelete: "restrict",
    }),
    status: verificationStatusEnum("status").default("PENDING").notNull(),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    index("verifications_owner_id_idx").on(table.ownerId),
    index("verifications_business_id_idx").on(table.businessId),
    uniqueIndex("verifications_one_business_review_idx")
      .on(table.businessId)
      .where(sql`${table.type} = 'BUSINESS'`),
    index("verifications_location_id_idx").on(table.locationId),
    index("verifications_status_idx").on(table.status),
    check(
      "verifications_target_matches_type_check",
      sql`(${table.type} = 'OWNER' and ${table.ownerId} is not null and ${table.businessId} is null and ${table.locationId} is null)
        or (${table.type} = 'BUSINESS' and ${table.ownerId} is null and ${table.businessId} is not null and ${table.locationId} is null)
        or (${table.type} = 'OUTLET' and ${table.ownerId} is null and ${table.businessId} is null and ${table.locationId} is not null)`,
    ),
    check(
      "verifications_review_time_check",
      sql`${table.reviewedAt} is null or ${table.reviewedAt} >= ${table.submittedAt}`,
    ),
  ],
);
