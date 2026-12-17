-- Spending page and limits per service (18 December 2026 ticket, job 1; lib/spending). Additive only: three new
-- tables and two indexes. No limit is set by this migration, and no row means no limit, so nothing changes until
-- an administrator sets one in Admin > Spending. The code works without these tables: a limit that cannot be
-- read never stops a call.
--
-- service_spend_limits: the most a service (lib/spending/services.ts) may cost per UTC day and per UTC month, in
-- USD. Null: no limit.
CREATE TABLE "service_spend_limits" (
	"service" text PRIMARY KEY NOT NULL,
	"daily_usd" numeric(10, 2),
	"monthly_usd" numeric(10, 2),
	"updated_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "service_spend_limits_positive_check" CHECK (("service_spend_limits"."daily_usd" is null or "service_spend_limits"."daily_usd" > 0) and ("service_spend_limits"."monthly_usd" is null or "service_spend_limits"."monthly_usd" > 0))
);
--> statement-breakpoint
ALTER TABLE "service_spend_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- service_spend_notices: what the team was told, once per service, kind and period. kind: 'warning' (80%),
-- 'reached' (100%) or 'provider_limit' (the service itself refused because of the limit set in its own account).
-- period: the UTC day '2026-12-18' or month '2026-12'. emailed_at null: not sent yet, tried again later.
CREATE TABLE "service_spend_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service" text NOT NULL,
	"kind" text NOT NULL,
	"period" text NOT NULL,
	"spent_usd" numeric(12, 4),
	"limit_usd" numeric(10, 2),
	"detail" text,
	"claimed_at" timestamp DEFAULT now() NOT NULL,
	"emailed_at" timestamp,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "service_spend_notices_kind_check" CHECK ("service_spend_notices"."kind" in ('warning', 'reached', 'provider_limit'))
);
--> statement-breakpoint
ALTER TABLE "service_spend_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "service_spend_notices_once_uidx" ON "service_spend_notices" USING btree ("service","kind","period");--> statement-breakpoint
-- platform_usage_events: what RepGet itself paid for, with no customer behind it (its own blog, the free tools,
-- visitors' chats). usage_events needs an organization, so these costs were recorded nowhere or only on the
-- visitor's reservation.
CREATE TABLE "platform_usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"provider" text NOT NULL,
	"model" text,
	"purpose" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"cost_usd" numeric(10, 6),
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform_usage_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "platform_usage_events_created_idx" ON "platform_usage_events" USING btree ("created_at");--> statement-breakpoint
-- The totals of a day or a month over every customer, and the cost of one article.
CREATE INDEX "usage_events_created_idx" ON "usage_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "usage_events_article_idx" ON "usage_events" USING btree (("metadata" ->> 'articleId')) WHERE "usage_events"."metadata" ->> 'articleId' is not null;
