ALTER TABLE "campus"."offering_article" DROP CONSTRAINT "offering_article_program_unit_id_program_unit_id_fk";
--> statement-breakpoint
DROP INDEX "campus"."article_subject_slug_idx";--> statement-breakpoint
DROP INDEX "campus"."offering_article_home_position_idx";--> statement-breakpoint
ALTER TABLE "campus"."article" ADD COLUMN "year" integer;--> statement-breakpoint
-- As 0019 did with the units: the year it was written in.
UPDATE "campus"."article" SET "year" = extract(year from "created_at" at time zone 'America/Argentina/Buenos_Aires');--> statement-breakpoint
ALTER TABLE "campus"."article" ALTER COLUMN "year" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD COLUMN "version_of" uuid;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD COLUMN "program_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."article_version" ADD COLUMN "title" text;--> statement-breakpoint
UPDATE "campus"."article_version" v SET "title" = a."title" FROM "campus"."article" a WHERE a."id" = v."article_id";--> statement-breakpoint
ALTER TABLE "campus"."article_version" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."article_version" ADD COLUMN "subtitle" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."article_version" ADD COLUMN "image_id" uuid;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD CONSTRAINT "article_version_of_article_id_fk" FOREIGN KEY ("version_of") REFERENCES "campus"."article"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."article" ADD CONSTRAINT "article_program_unit_id_program_unit_id_fk" FOREIGN KEY ("program_unit_id") REFERENCES "campus"."program_unit"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."article_version" ADD CONSTRAINT "article_version_image_id_upload_id_fk" FOREIGN KEY ("image_id") REFERENCES "campus"."upload"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "article_subject_year_slug_idx" ON "campus"."article" USING btree ("subject_id","year","slug");--> statement-breakpoint
-- What each offering said of its place is now said once, by the article.
UPDATE "campus"."article" a SET "position" = (SELECT coalesce(min(o."position"), 0) FROM "campus"."offering_article" o WHERE o."article_id" = a."id"), "program_unit_id" = (SELECT u."id" FROM "campus"."offering_article" o JOIN "campus"."program_unit" u ON u."id" = o."program_unit_id" AND u."year" = a."year" WHERE o."article_id" = a."id" ORDER BY o."created_at" DESC LIMIT 1);--> statement-breakpoint
ALTER TABLE "campus"."offering_article" DROP COLUMN "program_unit_id";--> statement-breakpoint
ALTER TABLE "campus"."offering_article" DROP COLUMN "position";