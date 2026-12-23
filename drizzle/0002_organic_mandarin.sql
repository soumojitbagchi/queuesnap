CREATE TABLE "guest_queue_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_queue_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "outlet_queues" (
	"location_id" uuid PRIMARY KEY NOT NULL,
	"accepting" boolean DEFAULT false NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL,
	"active_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outlet_queues_counts_check" CHECK ("outlet_queues"."last_number" >= 0 and "outlet_queues"."active_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "queue_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"preferred_staff_id" uuid,
	"assigned_staff_id" uuid,
	"user_id" uuid,
	"guest_session_id" uuid,
	"request_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"customer_name" varchar(100) NOT NULL,
	"customer_phone" varchar(32) NOT NULL,
	"status" varchar(20) DEFAULT 'WAITING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_tickets_owner_check" CHECK (("queue_tickets"."user_id" is null) <> ("queue_tickets"."guest_session_id" is null)),
	CONSTRAINT "queue_tickets_status_check" CHECK ("queue_tickets"."status" in ('WAITING', 'CALLED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
	CONSTRAINT "queue_tickets_number_check" CHECK ("queue_tickets"."number" > 0)
);
--> statement-breakpoint
ALTER TABLE "outlet_queues" ADD CONSTRAINT "outlet_queues_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_location_id_outlet_queues_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."outlet_queues"("location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_guest_session_id_guest_queue_sessions_id_fk" FOREIGN KEY ("guest_session_id") REFERENCES "public"."guest_queue_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "services_id_location_unique" ON "services" USING btree ("id","location_id");--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_service_location_fk" FOREIGN KEY ("service_id","location_id") REFERENCES "public"."services"("id","location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_preferred_staff_location_fk" FOREIGN KEY ("preferred_staff_id","location_id") REFERENCES "public"."staff_locations"("staff_id","location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_tickets" ADD CONSTRAINT "queue_tickets_assigned_staff_location_fk" FOREIGN KEY ("assigned_staff_id","location_id") REFERENCES "public"."staff_locations"("staff_id","location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "queue_tickets_location_status_idx" ON "queue_tickets" USING btree ("location_id","status","number");--> statement-breakpoint
CREATE UNIQUE INDEX "queue_tickets_location_number_unique" ON "queue_tickets" USING btree ("location_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "queue_tickets_guest_request_unique" ON "queue_tickets" USING btree ("guest_session_id","request_id") WHERE "queue_tickets"."guest_session_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "queue_tickets_user_request_unique" ON "queue_tickets" USING btree ("user_id","request_id") WHERE "queue_tickets"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "queue_tickets_active_staff_unique" ON "queue_tickets" USING btree ("assigned_staff_id") WHERE "queue_tickets"."assigned_staff_id" is not null and "queue_tickets"."status" in ('CALLED', 'IN_PROGRESS');--> statement-breakpoint