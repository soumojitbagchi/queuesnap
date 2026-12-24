import { check, index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { verifications } from "./verifications";

// Evidence stays in the database, never in the public media CDN.
export const verificationSubmissions = pgTable("verification_submissions", {
  verificationId: uuid("verification_id").primaryKey().references(() => verifications.id, { onDelete: "cascade" }),
  details: jsonb("details").notNull(),
  state: varchar("state", { length: 20 }).notNull().default("SUBMITTED"),
  photo: text("photo"),
  photoType: varchar("photo_type", { length: 40 }),
  document: text("document"),
  documentType: varchar("document_type", { length: 40 }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [check("verification_submission_state_check", sql`${table.state} in ('SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED')`)]);

export const verificationEvents = pgTable("verification_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  verificationId: uuid("verification_id").notNull().references(() => verifications.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 20 }).notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [index("verification_events_review_idx").on(table.verificationId), check("verification_event_action_check", sql`${table.action} in ('SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED')`)]);
