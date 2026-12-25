-- Refuse incompatible existing data before changing the schema. Reconcile it explicitly.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "staff_locations" sl
    JOIN "staff" s ON s."id" = sl."staff_id"
    JOIN "business_locations" l ON l."id" = sl."location_id"
    WHERE s."business_id" <> l."business_id"
  ) THEN
    RAISE EXCEPTION 'staff foundation: cross-business staff assignments require reconciliation';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "staff" WHERE "user_id" IS NOT NULL
    GROUP BY "business_id", "user_id" HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'staff foundation: duplicate linked staff identities require reconciliation';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_id_business_unique" UNIQUE("id","business_id");--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_id_business_unique" UNIQUE("id","business_id");--> statement-breakpoint
CREATE TABLE "staff_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"staff_id" uuid,
	"email" varchar(320) NOT NULL,
	"role" "outlet_access_role" NOT NULL,
	"token_digest" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"invited_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_invitations_email_check" CHECK ("staff_invitations"."email" = lower(trim("staff_invitations"."email")) and length("staff_invitations"."email") > 0),
	CONSTRAINT "staff_invitations_role_check" CHECK ("staff_invitations"."role" in ('MANAGER', 'STAFF')),
	CONSTRAINT "staff_invitations_expiry_check" CHECK ("staff_invitations"."expires_at" > "staff_invitations"."created_at"),
	CONSTRAINT "staff_invitations_state_check" CHECK (("staff_invitations"."accepted_at" is null or "staff_invitations"."revoked_at" is null) and ("staff_invitations"."accepted_at" is null or "staff_invitations"."accepted_at" >= "staff_invitations"."created_at") and ("staff_invitations"."revoked_at" is null or "staff_invitations"."revoked_at" >= "staff_invitations"."created_at"))
);
--> statement-breakpoint
CREATE TABLE "staff_schedule_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"exception_date" date NOT NULL,
	"is_unavailable" boolean DEFAULT false NOT NULL,
	"start_time" time,
	"end_time" time,
	"ends_next_day" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_schedule_exceptions_time_check" CHECK (("staff_schedule_exceptions"."is_unavailable" and "staff_schedule_exceptions"."start_time" is null and "staff_schedule_exceptions"."end_time" is null and not "staff_schedule_exceptions"."ends_next_day") or (not "staff_schedule_exceptions"."is_unavailable" and "staff_schedule_exceptions"."start_time" is not null and "staff_schedule_exceptions"."end_time" is not null and "staff_schedule_exceptions"."start_time" < time '24:00' and "staff_schedule_exceptions"."end_time" < time '24:00' and ((not "staff_schedule_exceptions"."ends_next_day" and "staff_schedule_exceptions"."end_time" > "staff_schedule_exceptions"."start_time") or ("staff_schedule_exceptions"."ends_next_day" and "staff_schedule_exceptions"."end_time" <= "staff_schedule_exceptions"."start_time"))))
);
--> statement-breakpoint
CREATE TABLE "staff_weekly_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"ends_next_day" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_weekly_shifts_day_check" CHECK ("staff_weekly_shifts"."day_of_week" between 0 and 6),
	CONSTRAINT "staff_weekly_shifts_time_check" CHECK ("staff_weekly_shifts"."start_time" < time '24:00' and "staff_weekly_shifts"."end_time" < time '24:00' and (("staff_weekly_shifts"."ends_next_day" = false and "staff_weekly_shifts"."end_time" > "staff_weekly_shifts"."start_time") or ("staff_weekly_shifts"."ends_next_day" = true and "staff_weekly_shifts"."end_time" <= "staff_weekly_shifts"."start_time")))
);
--> statement-breakpoint
CREATE TABLE "staff_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"location_id" uuid,
	"actor_user_id" uuid NOT NULL,
	"action" varchar(100) NOT NULL,
	"target_type" varchar(50) NOT NULL,
	"target_id" uuid NOT NULL,
	"before_data" jsonb,
	"after_data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "staff_locations" ADD COLUMN "business_id" uuid;--> statement-breakpoint
UPDATE "staff_locations" AS sl SET "business_id" = s."business_id" FROM "staff" AS s WHERE s."id" = sl."staff_id";--> statement-breakpoint
ALTER TABLE "staff_locations" ALTER COLUMN "business_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_locations" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_location_business_fk" FOREIGN KEY ("location_id","business_id") REFERENCES "public"."business_locations"("id","business_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_staff_business_fk" FOREIGN KEY ("staff_id","business_id") REFERENCES "public"."staff"("id","business_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_schedule_exceptions" ADD CONSTRAINT "staff_schedule_exceptions_assignment_id_staff_locations_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."staff_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_weekly_shifts" ADD CONSTRAINT "staff_weekly_shifts_assignment_id_staff_locations_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."staff_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_audit_events" ADD CONSTRAINT "staff_audit_events_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_audit_events" ADD CONSTRAINT "staff_audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_audit_events" ADD CONSTRAINT "staff_audit_events_location_business_fk" FOREIGN KEY ("location_id","business_id") REFERENCES "public"."business_locations"("id","business_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invitations_token_digest_unique" ON "staff_invitations" USING btree ("token_digest");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invitations_pending_email_location_unique" ON "staff_invitations" USING btree ("location_id","email") WHERE "staff_invitations"."accepted_at" is null and "staff_invitations"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "staff_invitations_business_location_idx" ON "staff_invitations" USING btree ("business_id","location_id");--> statement-breakpoint
CREATE INDEX "staff_schedule_exceptions_assignment_date_idx" ON "staff_schedule_exceptions" USING btree ("assignment_id","exception_date");--> statement-breakpoint
CREATE INDEX "staff_weekly_shifts_assignment_day_idx" ON "staff_weekly_shifts" USING btree ("assignment_id","day_of_week");--> statement-breakpoint
CREATE INDEX "staff_audit_events_business_time_idx" ON "staff_audit_events" USING btree ("business_id","created_at","id");--> statement-breakpoint
CREATE INDEX "staff_audit_events_location_time_idx" ON "staff_audit_events" USING btree ("location_id","created_at","id");--> statement-breakpoint
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_staff_business_fk" FOREIGN KEY ("staff_id","business_id") REFERENCES "public"."staff"("id","business_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_location_business_fk" FOREIGN KEY ("location_id","business_id") REFERENCES "public"."business_locations"("id","business_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_business_user_unique" ON "staff" USING btree ("business_id","user_id") WHERE "staff"."user_id" is not null;