CREATE TABLE "campus"."run_revision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" integer NOT NULL,
	"students" integer[] NOT NULL,
	"requested_by" integer NOT NULL,
	"reason" text NOT NULL,
	"comment" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" integer
);
--> statement-breakpoint
ALTER TABLE "campus"."run_grading" ADD COLUMN "revisions" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."run_grading" ADD COLUMN "revisions_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campus"."run_revision" ADD CONSTRAINT "run_revision_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."run_revision" ADD CONSTRAINT "run_revision_answered_by_user_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "run_revision_run_idx" ON "campus"."run_revision" USING btree ("run_id");