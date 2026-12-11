CREATE TYPE "public"."entity_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."outlet_access_role" AS ENUM('MANAGER', 'STAFF', 'VIEWER');--> statement-breakpoint
CREATE TYPE "public"."staff_availability_status" AS ENUM('AVAILABLE', 'ON_BREAK', 'OFFLINE');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."verification_type" AS ENUM('OWNER', 'BUSINESS', 'OUTLET');--> statement-breakpoint
CREATE TABLE "auth_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "auth_rate_limits_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" uuid NOT NULL,
	CONSTRAINT "auth_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "business_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"allow_guest_users" boolean DEFAULT true NOT NULL,
	"allow_staff_selection" boolean DEFAULT true NOT NULL,
	"grace_period_minutes" integer DEFAULT 5 NOT NULL,
	"reassignment_timeout_minutes" integer DEFAULT 15 NOT NULL,
	"max_guest_entries_per_day" integer DEFAULT 3 NOT NULL,
	"max_queue_size" integer,
	"allow_customer_cancellation" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_settings_grace_period_nonnegative_check" CHECK ("business_settings"."grace_period_minutes" >= 0),
	CONSTRAINT "business_settings_reassignment_timeout_nonnegative_check" CHECK ("business_settings"."reassignment_timeout_minutes" >= 0),
	CONSTRAINT "business_settings_guest_entries_nonnegative_check" CHECK ("business_settings"."max_guest_entries_per_day" >= 0),
	CONSTRAINT "business_settings_queue_size_positive_check" CHECK ("business_settings"."max_queue_size" is null or "business_settings"."max_queue_size" > 0)
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"state" varchar(100) NOT NULL,
	"postal_code" varchar(20) NOT NULL,
	"country_code" char(2) NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"google_place_id" text,
	"timezone" varchar(100) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_locations_latitude_range_check" CHECK ("business_locations"."latitude" between -90 and 90),
	CONSTRAINT "business_locations_longitude_range_check" CHECK ("business_locations"."longitude" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "business_operating_hours" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"opening_time" time,
	"closing_time" time,
	"is_closed" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_operating_hours_location_day_unique" UNIQUE("location_id","day_of_week"),
	CONSTRAINT "business_operating_hours_day_range_check" CHECK ("business_operating_hours"."day_of_week" between 0 and 6),
	CONSTRAINT "business_operating_hours_times_check" CHECK (("business_operating_hours"."is_closed" and "business_operating_hours"."opening_time" is null and "business_operating_hours"."closing_time" is null)
        or (not "business_operating_hours"."is_closed" and "business_operating_hours"."opening_time" is not null and "business_operating_hours"."closing_time" is not null))
);
--> statement-breakpoint
CREATE TABLE "operating_hours_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"date" date NOT NULL,
	"is_closed" boolean DEFAULT false NOT NULL,
	"opening_time" time,
	"closing_time" time,
	"reason" text,
	CONSTRAINT "operating_hours_exceptions_location_date_unique" UNIQUE("location_id","date"),
	CONSTRAINT "operating_hours_exceptions_times_check" CHECK (("operating_hours_exceptions"."is_closed" and "operating_hours_exceptions"."opening_time" is null and "operating_hours_exceptions"."closing_time" is null)
        or (not "operating_hours_exceptions"."is_closed" and "operating_hours_exceptions"."opening_time" is not null and "operating_hours_exceptions"."closing_time" is not null))
);
--> statement-breakpoint
CREATE TABLE "outlet_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"role" "outlet_access_role" NOT NULL,
	"granted_by" uuid NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "outlet_access_revocation_time_check" CHECK ("outlet_access"."revoked_at" is null or "outlet_access"."revoked_at" >= "outlet_access"."granted_at")
);
--> statement-breakpoint
CREATE TABLE "outlet_qr_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"token" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "outlet_qr_codes_expiry_time_check" CHECK ("outlet_qr_codes"."expires_at" is null or "outlet_qr_codes"."expires_at" > "outlet_qr_codes"."created_at"),
	CONSTRAINT "outlet_qr_codes_revocation_time_check" CHECK ("outlet_qr_codes"."revoked_at" is null or "outlet_qr_codes"."revoked_at" >= "outlet_qr_codes"."created_at"),
	CONSTRAINT "outlet_qr_codes_revoked_inactive_check" CHECK ("outlet_qr_codes"."revoked_at" is null or not "outlet_qr_codes"."is_active")
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"price" numeric(12, 2) NOT NULL,
	"duration_minutes" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_price_nonnegative_check" CHECK ("services"."price" >= 0),
	CONSTRAINT "services_duration_positive_check" CHECK ("services"."duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"user_id" uuid,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"status" "staff_availability_status" DEFAULT 'OFFLINE' NOT NULL,
	"available_from" timestamp with time zone DEFAULT now() NOT NULL,
	"available_until" timestamp with time zone,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_availability_time_range_check" CHECK ("staff_availability"."available_until" is null or "staff_availability"."available_until" > "staff_availability"."available_from")
);
--> statement-breakpoint
CREATE TABLE "staff_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_locations_staff_location_unique" UNIQUE("staff_id","location_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone" varchar(32),
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "verification_type" NOT NULL,
	"owner_id" uuid,
	"business_id" uuid,
	"location_id" uuid,
	"status" "verification_status" DEFAULT 'PENDING' NOT NULL,
	"submitted_by" uuid NOT NULL,
	"reviewed_by" uuid,
	"review_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "verifications_target_matches_type_check" CHECK (("verifications"."type" = 'OWNER' and "verifications"."owner_id" is not null and "verifications"."business_id" is null and "verifications"."location_id" is null)
        or ("verifications"."type" = 'BUSINESS' and "verifications"."owner_id" is null and "verifications"."business_id" is not null and "verifications"."location_id" is null)
        or ("verifications"."type" = 'OUTLET' and "verifications"."owner_id" is null and "verifications"."business_id" is null and "verifications"."location_id" is not null)),
	CONSTRAINT "verifications_review_time_check" CHECK ("verifications"."reviewed_at" is null or "verifications"."reviewed_at" >= "verifications"."submitted_at")
);
--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_operating_hours" ADD CONSTRAINT "business_operating_hours_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_hours_exceptions" ADD CONSTRAINT "operating_hours_exceptions_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_access" ADD CONSTRAINT "outlet_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_access" ADD CONSTRAINT "outlet_access_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_access" ADD CONSTRAINT "outlet_access_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_qr_codes" ADD CONSTRAINT "outlet_qr_codes_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_assignment_fk" FOREIGN KEY ("staff_id","location_id") REFERENCES "public"."staff_locations"("staff_id","location_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_locations" ADD CONSTRAINT "staff_locations_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_account_unique" ON "auth_accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "business_settings_owner_id_idx" ON "business_settings" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_settings_location_id_unique" ON "business_settings" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "business_locations_business_id_idx" ON "business_locations" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_locations_slug_unique" ON "business_locations" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "outlet_access_location_id_idx" ON "outlet_access" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_access_active_user_location_unique" ON "outlet_access" USING btree ("user_id","location_id") WHERE "outlet_access"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "outlet_qr_codes_location_id_idx" ON "outlet_qr_codes" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_qr_codes_token_unique" ON "outlet_qr_codes" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_qr_codes_active_location_unique" ON "outlet_qr_codes" USING btree ("location_id") WHERE "outlet_qr_codes"."is_active" and "outlet_qr_codes"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "services_location_id_idx" ON "services" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "staff_business_id_idx" ON "staff" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "staff_user_id_idx" ON "staff" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_availability_staff_unique" ON "staff_availability" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_locations_location_id_idx" ON "staff_locations" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "verifications_owner_id_idx" ON "verifications" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "verifications_business_id_idx" ON "verifications" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "verifications_location_id_idx" ON "verifications" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "verifications_status_idx" ON "verifications" USING btree ("status");