ALTER TABLE "campus"."article" ADD COLUMN "activity_id" integer;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD CONSTRAINT "article_activity_id_unique" UNIQUE("activity_id");