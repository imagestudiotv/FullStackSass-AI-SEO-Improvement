import { permanentRedirect } from "next/navigation";

import { SUPPORT_EMAIL, WEBSITE_BUILD_TOPIC, WEBSITE_CREATION_PATH, WEBSITE_IMPROVEMENTS_PATH, websiteBuildRedirect } from "@/lib/config/site";
import { getMessages } from "@/lib/i18n/messages";
import { ContactContent } from "../static-pages";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

const t = getMessages("en");

export const metadata = {
  title: t.contact.metaTitle,
  description: t.contact.metaDescription,
  ...publicPageMetadata("/contact"),
};

/**
 * Contact page: the support address, and the feedback form (lib/feedback,
 * 2026-10-19), which has its own limits, spam checks and delivery to the
 * administrators. Questions still go to the address.
 */
export default async function ContactPage({
  searchParams,
}: PageProps<"/contact">) {
  /**
   * ?about=audit_fix was the "We fix the errors for you" add-on's quote
   * request. That add-on was replaced by the website improvements page (Dec 8
   * ticket), where the request opens a project with the team, so old links
   * go there.
   */
  const params = await searchParams;
  if (params.about === "audit_fix") permanentRedirect(WEBSITE_IMPROVEMENTS_PATH);

  // The homepage's old "We'll build one for you" link: that has a page of its own now.
  if (params.about === WEBSITE_BUILD_TOPIC) {
    permanentRedirect(websiteBuildRedirect(WEBSITE_CREATION_PATH, params));
  }

  return (
    <ContactContent
      t={t}
      locale="en"
      supportEmail={SUPPORT_EMAIL}
      subject="Question about RepGet"
    />
  );
}
