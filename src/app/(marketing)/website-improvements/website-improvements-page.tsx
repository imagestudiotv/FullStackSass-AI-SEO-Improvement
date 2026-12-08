import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n/config";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { FUNNEL_COPY } from "@/lib/marketing/website-funnel/copy";

import { WebsiteImprovementsFunnel } from "./improvements-funnel";

/**
 * /website-improvements (Dec 8 ticket: the client's repget-website-improvements-v3.html)
 * in the site's own frame. It replaced the "We fix the errors for you"
 * add-on. Only this language's words go to the browser.
 */
export function WebsiteImprovementsContent({ locale = DEFAULT_LOCALE }: { locale?: Locale }) {
  return (
    <WebsiteImprovementsFunnel
      locale={locale}
      t={WEBSITE_IMPROVEMENTS_COPY[locale]}
      f={FUNNEL_COPY[locale]}
      contactHref={localePath(locale, "/contact")}
      signInPath={localePath(locale, "/sign-in")}
    />
  );
}
