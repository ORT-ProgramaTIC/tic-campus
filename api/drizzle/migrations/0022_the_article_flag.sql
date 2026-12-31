CREATE TABLE "campus"."article_flag" (
	"offering_home_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	"is_new" boolean DEFAULT false NOT NULL,
	"optional" boolean DEFAULT false NOT NULL,
	CONSTRAINT "article_flag_offering_home_id_article_id_pk" PRIMARY KEY("offering_home_id","article_id")
);
--> statement-breakpoint
ALTER TABLE "campus"."article_flag" ADD CONSTRAINT "article_flag_offering_home_id_offering_home_id_fk" FOREIGN KEY ("offering_home_id") REFERENCES "campus"."offering_home"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus"."article_flag" ADD CONSTRAINT "article_flag_article_id_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "campus"."article"("id") ON DELETE no action ON UPDATE no action;