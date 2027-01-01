CREATE TABLE "campus"."exam_paper" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"activity_id" integer NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"runs" integer[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus"."exam_papers_published" (
	"run_id" integer PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE INDEX "exam_paper_activity_idx" ON "campus"."exam_paper" USING btree ("activity_id");