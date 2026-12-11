import { readImageStudioCopy, readImageStudioStory } from "@/lib/success-stories/image-studio-read";

import { CaseStudyPage, caseStudyMetadata } from "./case-study";

/**
 * The Image Studio case study, English. The October reading lives in
 * lib/marketing/case-study-image-studio.ts; the figures, dates and monthly
 * updates are edited in Admin -> Success stories -> Image Studio.
 */
export async function generateMetadata() {
  return caseStudyMetadata("en", (await readImageStudioCopy()).en);
}

/** Built ahead and refreshed at most hourly; a save in the admin refreshes it at once (lib/admin/image-studio-story.ts). */
export const revalidate = 3600;

export default async function ImageStudioCaseStudyPage() {
  return <CaseStudyPage locale="en" story={await readImageStudioStory()} />;
}
