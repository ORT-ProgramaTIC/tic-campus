CREATE TABLE "campus"."intensification_slot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"block" integer NOT NULL,
	"offering_id" integer NOT NULL,
	"teacher_ids" integer[] NOT NULL,
	"ambito" text,
	"note" text,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campus"."intensification_slot" ADD CONSTRAINT "intensification_slot_offering_id_offering_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."offering"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."intensification_slot" ADD CONSTRAINT "intensification_slot_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "intensification_slot_date_block_offering_idx" ON "campus"."intensification_slot" USING btree ("date","block","offering_id");