CREATE TABLE "campus"."student_redo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_home_id" uuid NOT NULL,
	"student_id" integer NOT NULL,
	"title" text NOT NULL,
	"value" numeric(4, 2) NOT NULL,
	"feedback" text NOT NULL,
	"covers" integer[] NOT NULL,
	"recorded_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campus"."offering_home" ADD COLUMN "marks_weight" integer DEFAULT 70 NOT NULL;--> statement-breakpoint
ALTER TABLE "campus"."student_redo" ADD CONSTRAINT "student_redo_offering_home_id_offering_home_id_fk" FOREIGN KEY ("offering_home_id") REFERENCES "campus"."offering_home"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."student_redo" ADD CONSTRAINT "student_redo_student_id_user_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."student_redo" ADD CONSTRAINT "student_redo_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_redo_home_idx" ON "campus"."student_redo" USING btree ("offering_home_id");