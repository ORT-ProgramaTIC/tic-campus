DROP INDEX "campus"."program_unit_subject_position_idx";--> statement-breakpoint
ALTER TABLE "campus"."program_unit" ADD COLUMN "year" integer;--> statement-breakpoint
-- No unit said which year it was for; the one it was written in is the closest.
UPDATE "campus"."program_unit" SET "year" = extract(year from "created_at" at time zone 'America/Argentina/Buenos_Aires');--> statement-breakpoint
ALTER TABLE "campus"."program_unit" ALTER COLUMN "year" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "program_unit_subject_year_position_idx" ON "campus"."program_unit" USING btree ("subject_id","year","position");