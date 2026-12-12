ALTER TABLE "book_reports" ADD COLUMN "reviewer_id" uuid;--> statement-breakpoint
ALTER TABLE "book_reports" ADD COLUMN "resolution" text;--> statement-breakpoint
ALTER TABLE "book_reports" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "file_type" text DEFAULT 'epub' NOT NULL;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "file_name" text;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "file_size" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "file_hash" text;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "isbn" text;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "book_submissions" ADD COLUMN "import_error" text;--> statement-breakpoint
ALTER TABLE "book_reports" ADD CONSTRAINT "book_reports_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "book_reports_book_id_index" ON "book_reports" USING btree ("book_id");