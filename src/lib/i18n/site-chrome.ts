import "server-only";

import { AI_BLOG_WRITER_LINK_LABEL } from "@/lib/i18n/ai-blog-writer";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { siteFrameWords, type SiteFrameWords } from "@/lib/i18n/frame/site-frame";
import { homeMenuCopy, type HomeRedesignCopy } from "@/lib/i18n/home-redesign";
import { siteMenuCopy, type SiteFrameCopy } from "@/lib/i18n/home/site-menu";
import { getMessages, type Messages } from "@/lib/i18n/messages";

/**
 * The few words the public site's header, footer and analytics cookie banner
 * (components/consent-banner.tsx) need, in every language.
 *
 * The header and footer are client components: only the address says which
 * language the visitor is reading, and the shared layout is not told it. They
 * used to call getMessages() themselves, and a client component that imports
 * messages.ts sends the WHOLE of it to the browser - every language and the
 * signed-in app's strings, about 770 KB of JavaScript (240 KB compressed) on
 * every public page, for some twenty labels. It was the largest download on
 * the home page and what kept its mobile PageSpeed score out of the green.
 *
 * So the server picks these words out here and passes them down as props (a
 * few KB for all five languages); the components still choose the language
 * from the address. A client component must never import messages.ts itself
 * - only its types (`import type`).
 *
 * `a11y` is what only a screen reader hears - the menu button, the phone
 * menu's close button, the language switcher, the logo link and the night
 * mode button (also its hover tip). They were English on every page; the
 * words are the app's own (`app.common`).
 *
 * `menu` is the header's Features and Integrations menus' names and the
 * Integrations menu's words (client's design, 2026-11-03). Its words live with the homepage redesign's copy
 * (lib/i18n/home-redesign.ts); they are picked out here for the same reason,
 * so the header never imports that file either - only the menu's slice of it
 * reaches the browser.
 *
 * `site` is what the design added around those menus and the footer's "Back to
 * top" (lib/i18n/home/site-menu.ts). The words of the menus' drawings and each
 * channel's line are not here: they are about half of `site`, sent in five
 * languages to every visitor for menus most never open, so the header loads
 * them when a menu is about to open (marketing-nav.tsx). None of them is in
 * the page's HTML before that, so search engines read the same links and text.
 */
export type SiteChromeA11y = Pick<Messages["app"]["common"], "openMenu" | "changeLanguage" | "brandHome" | "close" | "darkMode">;

export type SiteChrome = Record<
  Locale,
  Pick<Messages, "nav" | "consent"> & {
    /** The footer's words, plus the AI Blog Writer page's name (lib/i18n/ai-blog-writer.ts, its own file rather than messages.ts). */
    footer: Messages["footer"] & { aiBlogWriter: string };
    a11y: SiteChromeA11y;
    menu: HeaderMenuCopy;
    site: SiteFrameCopy;
    /** The 2026-12-08 design's header button, Features menu, closing band, support panel and cookie bar (lib/i18n/frame/site-frame.ts). */
    frame: SiteFrameWords;
  }
>;

/** The same, plus the "page not found" copy, for the 404 page. */
export type NotFoundCopy = Record<
  Locale,
  Pick<Messages, "nav" | "footer" | "notFound">
>;

/**
 * The menus' words the header uses: the two menus' names and the Integrations
 * menu's. (Since the 2026-12-08 design the Features menu is a plain list whose
 * words are `frame.featuresMenu`; the old showcase's tool texts and drawings
 * are no longer sent to every visitor.)
 */
export type HeaderMenuCopy = Pick<
  HomeRedesignCopy["menu"],
  "features" | "integrations" | "socialHead" | "socialSub" | "platforms" | "siteHead" | "siteSub" | "connections" | "footerTitle" | "footerBody" | "explore"
>;

function headerMenuCopy(locale: Locale): HeaderMenuCopy {
  const { features, integrations, socialHead, socialSub, platforms, siteHead, siteSub, connections, footerTitle, footerBody, explore } = homeMenuCopy(locale);
  return { features, integrations, socialHead, socialSub, platforms, siteHead, siteSub, connections, footerTitle, footerBody, explore };
}

/** What the header and footer need before any menu is open. */
function siteFrameCopy(locale: Locale): SiteFrameCopy {
  const { primaryNav, closeMenu, modes, backToTop, backToTopLabel } = siteMenuCopy(locale);
  return { primaryNav, closeMenu, modes, backToTop, backToTopLabel };
}

export function siteChrome(): SiteChrome {
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const t = getMessages(locale);
      const { openMenu, changeLanguage, brandHome, close, darkMode } = t.app.common;
      return [
        locale,
        {
          nav: t.nav,
          footer: { ...t.footer, aiBlogWriter: AI_BLOG_WRITER_LINK_LABEL[locale] },
          consent: t.consent,
          a11y: { openMenu, changeLanguage, brandHome, close, darkMode },
          menu: headerMenuCopy(locale),
          site: siteFrameCopy(locale),
          frame: siteFrameWords(locale),
        },
      ];
    }),
  ) as SiteChrome;
}

export function notFoundCopy(): NotFoundCopy {
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const t = getMessages(locale);
      return [locale, { nav: t.nav, footer: t.footer, notFound: t.notFound }];
    }),
  ) as NotFoundCopy;
}
