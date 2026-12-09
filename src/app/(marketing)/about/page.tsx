import { ABOUT_COPY } from "@/lib/marketing/about/copy";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { readImageStudioSettings } from "@/lib/success-stories/image-studio-read";

import { AboutPageContent } from "./about-page";

const t = ABOUT_COPY.en;

export const metadata = {
  // The design's own title, which already names RepGet: not the "| RepGet" template on top.
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  ...publicPageMetadata("/about"),
};

/**
 * About page (client's design, repget-about-redesign-v3.html, 2026-12-04).
 * Other languages: [locale]/about, the same component with their copy
 * (lib/marketing/about/copy.ts).
 */
/** Refreshed at most hourly, and at once when Image Studio's figures are saved in the admin (lib/admin/image-studio-story.ts). */
export const revalidate = 3600;

export default async function AboutPage() {
  return <AboutPageContent imageStudio={await readImageStudioSettings()} />;
}
