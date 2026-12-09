import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n/config";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { FUNNEL_COPY } from "@/lib/marketing/website-funnel/copy";

import { WebsiteCreationFunnel } from "./creation-funnel";

/**
 * /website-creation (Dec 8 ticket: the client's repget-website-creation-v7.html)
 * in the site's own frame: the marketing layout supplies the real header,
 * footer, promo bar and theme, so the mockup's copies of them are not here.
 * Only this language's words go to the browser.
 */
export function WebsiteCreationContent({ locale = DEFAULT_LOCALE }: { locale?: Locale }) {
  return (
    <WebsiteCreationFunnel
      locale={locale}
      t={WEBSITE_CREATION_COPY[locale]}
      f={FUNNEL_COPY[locale]}
      contactHref={localePath(locale, "/contact")}
      signInPath={localePath(locale, "/sign-in")}
    />
  );
}
