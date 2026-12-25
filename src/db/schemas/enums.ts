import { pgEnum } from "drizzle-orm/pg-core";

export const entityStatusEnum = pgEnum("entity_status", [
  "ACTIVE",
  "INACTIVE",
]);

export const verificationTypeEnum = pgEnum("verification_type", [
  "OWNER",
  "BUSINESS",
  "OUTLET",
]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
]);

export const staffAvailabilityStatusEnum = pgEnum(
  "staff_availability_status",
  ["AVAILABLE", "ON_BREAK", "OFFLINE"],
);

export const outletAccessRoleEnum = pgEnum("outlet_access_role", [
  "MANAGER",
  "LEADER",
  "STAFF",
  "VIEWER",
]);
