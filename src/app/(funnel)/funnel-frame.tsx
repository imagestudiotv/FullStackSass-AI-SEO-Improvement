import Image from "next/image";
import Link from "next/link";

import { ConsentBanner, CookieSettingsButton } from "@/components/consent-banner";
import { localePath, type Locale } from "@/lib/i18n/config";
import { siteChrome } from "@/lib/i18n/site-chrome";

import { RootDocument } from "../root-document";

/**
 * The page around the start funnel: a root of its own (app/root-document.tsx
 * explains the others), because an ad's visitor answers one question at a
 * time and the site's menu, offer bar, footer columns and chat would only
 * compete with it. The logo, the legal links and the cookie choice stay, and
 * with ConsentBanner the same visit counting, under the same consent, as on
 * the public pages.
 *
 * Not a route: Next only gives meaning to its own file names.
 */
export function FunnelFrame({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const words = siteChrome()[locale];
  return (
    <RootDocument lang={locale}>
      <ConsentBanner copy={{ [locale]: { ...words.consent, ...words.frame.cookies } }} locale={locale} />
      {/* Room under the page while the cookie question is open: it lies over the bottom of a phone's screen. */}
      <div className="flex min-h-svh flex-col bg-background text-foreground in-data-consent-open:pb-44 sm:in-data-consent-open:pb-20">
        <header className="mx-auto flex w-full max-w-xl justify-center px-5 pt-5">
          <Link prefetch={false} href={localePath(locale, "/")} aria-label={words.a11y.brandHome} className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-primary/40">
            <Image src="/images/repget-logo.png" alt="RepGet" width={120} height={30} priority className="dark:hidden" />
            <Image src="/images/repget-logo-light.png" alt="" aria-hidden="true" width={120} height={30} className="hidden dark:block" />
          </Link>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mx-auto flex w-full max-w-xl flex-wrap justify-center gap-x-5 gap-y-1 px-5 pb-6 text-xs text-muted-foreground">
          <a href="/privacy" target="_blank" rel="noopener" className="inline-flex min-h-8 items-center hover:text-foreground hover:underline max-sm:min-h-9">
            {words.footer.privacy}
          </a>
          <a href="/terms" target="_blank" rel="noopener" className="inline-flex min-h-8 items-center hover:text-foreground hover:underline max-sm:min-h-9">
            {words.footer.terms}
          </a>
          <CookieSettingsButton label={words.consent.settings} className="min-h-8 hover:text-foreground hover:underline max-sm:min-h-9" />
        </footer>
      </div>
    </RootDocument>
  );
}
