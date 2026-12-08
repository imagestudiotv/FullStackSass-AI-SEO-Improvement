import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { WebsiteImprovementsContent } from "./website-improvements-page";

const t = WEBSITE_IMPROVEMENTS_COPY.en;

export const metadata = {
  title: t.metaTitle,
  description: t.metaDescription,
  ...publicPageMetadata("/website-improvements"),
};

/** Fixes and improvements to an existing website. Other languages: [locale]/website-improvements. */
export default function WebsiteImprovementsPage() {
  return <WebsiteImprovementsContent />;
}
