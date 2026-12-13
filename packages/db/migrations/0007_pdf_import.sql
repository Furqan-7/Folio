ALTER TYPE "public"."book_source" ADD VALUE 'pdf';--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "file_key" text;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "file_hash" text;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "report" jsonb;--> statement-breakpoint
CREATE INDEX "import_jobs_file_hash_index" ON "import_jobs" USING btree ("file_hash");