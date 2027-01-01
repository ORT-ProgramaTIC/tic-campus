CREATE TABLE "campus"."exam_students" (
	"run_id" integer PRIMARY KEY NOT NULL,
	"students" integer[] NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campus"."run_result" ADD COLUMN "absent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."exam" ADD COLUMN "covers" integer[] DEFAULT '{}' NOT NULL;