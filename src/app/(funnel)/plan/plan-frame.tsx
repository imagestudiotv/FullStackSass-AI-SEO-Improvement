import { ConsentBanner, CookieSettingsButton } from "@/components/consent-banner";
import type { Locale } from "@/lib/i18n/config";
import { siteChrome } from "@/lib/i18n/site-chrome";

import { RootDocument } from "../../root-document";

import "./plan-funnel.css";

/**
 * The page around the 30-day plan funnel (/plan): like the start funnel's
 * frame (../funnel-frame.tsx) - its own root, the cookie choice and with
 * ConsentBanner the same visit counting under the same consent - but the
 * design draws its own header (the logo, Back and the progress), so only the
 * legal links are added under it.
 */
export function PlanFrame({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const words = siteChrome()[locale];
  return (
    <RootDocument lang={locale}>
      <ConsentBanner copy={{ [locale]: { ...words.consent, ...words.frame.cookies } }} locale={locale} />
      <div className="rgf-frame in-data-consent-open:pb-44 sm:in-data-consent-open:pb-20">
        {children}
        <footer className="rgf-legal">
          <a href="/privacy" target="_blank" rel="noopener">
            {words.footer.privacy}
          </a>
          <a href="/terms" target="_blank" rel="noopener">
            {words.footer.terms}
          </a>
          <CookieSettingsButton label={words.consent.settings} className="rgf-legal-button" />
        </footer>
      </div>
    </RootDocument>
  );
}
