-- "RepGet Network" as a place to publish a post (client, 22 December 2026; docs/network.md, "Publishing from
-- Social and Videos"). One row per post RepGet put on the customer's Network profile from a video, a set of
-- slides or a social post: the unique (source_type, source_id) stops a second Network post of the same thing
-- however often it is clicked. Additive: a new table the code before this release does not read.
CREATE TABLE "network_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"club_post_id" uuid,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "network_shares" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "network_shares" ADD CONSTRAINT "network_shares_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_shares" ADD CONSTRAINT "network_shares_club_post_id_club_posts_id_fk" FOREIGN KEY ("club_post_id") REFERENCES "public"."club_posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "network_shares_source_uidx" ON "network_shares" USING btree ("source_type","source_id");
