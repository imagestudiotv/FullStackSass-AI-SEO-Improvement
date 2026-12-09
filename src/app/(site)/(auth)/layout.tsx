import type { Metadata } from "next";

import { BrandLogo } from "@/components/brand-logo";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SignInMobileStrip, SignInPoster } from "@/components/auth/sign-in-poster";
import { ConsentBanner } from "@/components/consent-banner";
import { siteFrameWords } from "@/lib/i18n/frame/site-frame";
import { SignUpShowcase } from "@/components/signup-showcase";
import { getAuthMessages } from "@/lib/i18n/app-locale";
import { signInCompactCopy } from "@/lib/i18n/sign-in-compact";

/**
 * Sign-in and sign-up: the form on the left, a panel on the right, each
 * page's own (components/auth/auth-frame.tsx). Sign-in is the client's compact
 * design (2026-12-08) with its cream poster; sign-up keeps the gecko and the
 * owl; from the Network (?source=network) the panel speaks for the Network.
 *
 * Sign-in and sign-up read the session to redirect a user who is already
 * logged in, so they cannot be prerendered — doing so would demand the auth
 * secrets at build time.
 */
export const dynamic = "force-dynamic";

/**
 * Sign-in and sign-up are not search results.
 *
 * /sign-up was showing in Google (client's launch review, 2026-10-03). noindex
 * keeps both pages out while `follow` still lets crawlers pass through their
 * links. Deliberately NOT disallowed in robots.ts: a crawler blocked from the
 * page never reads the noindex, and the URL can stay listed from links alone.
 */
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // The language these pages use: the site page they came from, or the browser's.
  const { locale, t } = await getAuthMessages();
  const compact = signInCompactCopy(locale);
  return (
    <AuthFrame
      lang={locale}
      consent={<ConsentBanner copy={{ [locale]: { ...t.consent, ...siteFrameWords(locale).cookies } }} locale={locale} clearOfForm />}
      logo={<BrandLogo height={30} priority />}
      compactLogo={<BrandLogo height={32} priority />}
      brandHome={t.app.common.brandHome}
      back={compact.back}
      signInLabel={t.app.auth.signIn}
      poster={<SignInPoster copy={compact} />}
      strip={<SignInMobileStrip copy={compact} />}
      signUpPanel={<SignUpShowcase locale={locale} />}
      networkPanel={<SignUpShowcase locale={locale} variant="network" />}
    >
      {children}
    </AuthFrame>
  );
}
