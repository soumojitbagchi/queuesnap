CREATE TABLE "verification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verification_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" varchar(20) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verification_event_action_check" CHECK ("verification_events"."action" in ('SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED'))
);
--> statement-breakpoint
CREATE TABLE "verification_submissions" (
	"verification_id" uuid PRIMARY KEY NOT NULL,
	"details" jsonb NOT NULL,
	"state" varchar(20) DEFAULT 'SUBMITTED' NOT NULL,
	"photo" text,
	"photo_type" varchar(40),
	"document" text,
	"document_type" varchar(40),
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verification_submission_state_check" CHECK ("verification_submissions"."state" in ('SUBMITTED', 'MORE_INFO', 'APPROVED', 'REJECTED'))
);
--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_verification_id_verifications_id_fk" FOREIGN KEY ("verification_id") REFERENCES "public"."verifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_submissions" ADD CONSTRAINT "verification_submissions_verification_id_verifications_id_fk" FOREIGN KEY ("verification_id") REFERENCES "public"."verifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verification_events_review_idx" ON "verification_events" USING btree ("verification_id");