-- Social formats (Daniel's ticket of 2026-12-12; src/lib/social/capabilities.ts). Additive only, all nullable:
--  * video_ideas.alt_text and social_suggestions.alt_text: a Pin's alt text, written by the AI with the
--    caption or post and editable in Review & publish. Null = the title, as before. Sent only while the Admin
--    switch pinterest_alt_text is on.
--  * video_ideas.slideshow_url: a carousel's slides made into a slideshow Short for YouTube (made when first
--    needed, only while the Admin switch social_formats_v2 is on); video_ideas.slideshow_rendering_at: the claim
--    that lets one slideshow render run per idea (a manual click and a scheduled publish never render twice).
-- An earlier build does not read them.
ALTER TABLE "video_ideas" ADD COLUMN IF NOT EXISTS "alt_text" text;--> statement-breakpoint
ALTER TABLE "video_ideas" ADD COLUMN IF NOT EXISTS "slideshow_url" text;--> statement-breakpoint
ALTER TABLE "video_ideas" ADD COLUMN IF NOT EXISTS "slideshow_rendering_at" timestamp;--> statement-breakpoint
ALTER TABLE "social_suggestions" ADD COLUMN IF NOT EXISTS "alt_text" text;
