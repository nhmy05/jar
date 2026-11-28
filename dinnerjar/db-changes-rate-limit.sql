-- Database change for the spam limit. Only adds one table.
CREATE TABLE IF NOT EXISTS "dinner_rate_limits" (
  "bucket" text PRIMARY KEY NOT NULL,
  "hits" integer NOT NULL,
  "reset_at" timestamp with time zone NOT NULL
);
