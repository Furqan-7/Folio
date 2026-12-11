CREATE TABLE "audio_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"voice_id" text NOT NULL,
	"status" "import_status" DEFAULT 'queued' NOT NULL,
	"chapters_done" smallint DEFAULT 0 NOT NULL,
	"chapters_total" smallint DEFAULT 0 NOT NULL,
	"characters" integer DEFAULT 0 NOT NULL,
	"error" text,
	"log" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audio_jobs" ADD CONSTRAINT "audio_jobs_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audio_jobs" ADD CONSTRAINT "audio_jobs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audio_jobs_created_at_index" ON "audio_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audio_jobs_book_id_index" ON "audio_jobs" USING btree ("book_id");