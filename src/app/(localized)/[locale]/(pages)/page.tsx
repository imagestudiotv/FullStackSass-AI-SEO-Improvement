import { notFound } from "next/navigation";

import { customerStoriesSection } from "@/lib/success-stories/stories";
import { getImageStudioCard } from "@/lib/success-stories/image-studio-read";
import { countContentCreated } from "@/lib/marketing/content-count";
import { trustedBusinesses } from "@/lib/marketing/trusted-businesses";
import { listPublishedTestimonials } from "@/lib/marketing/testimonials-db";
import { listPlansForPrebuiltPage } from "@/lib/billing";
import { freeFlowEnabled } from "@/lib/plans/free-flow-server";
import { getFreePlanCounter } from "@/lib/plans/free-plan-server";
import { isLocale, localePath } from "@/lib/i18n/config";
import { HOME_META } from "@/lib/seo/home-metadata";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { HomePageSections } from "@/app/(marketing)/home-page";
import { OrganizationSchema } from "@/app/(marketing)/organization-schema";
import { siteUrl } from "@/lib/site-url";
import { repgetOfferEnabled } from "@/lib/billing/repget-offer";

/**
 * Localised homepage: /es, /fr, /it, /de.
 *
 * Renders exactly the same sections as the English page, from the same
 * composition (home-page.tsx). This used to be a separate, much simpler page — one section
 * against the English page's nine — which meant switching language visibly
 * downgraded the site. Sharing the components makes that impossible: a section
 * added to the English homepage appears in every language automatically.
 *
 * hreflang tags tell search engines these are the same page in different
 * languages rather than duplicates competing with each other.
 */

/**
 * Built ahead and refreshed in the background at most hourly, instead of on
 * every visit (client's launch review, 2026-10-03: mobile PageSpeed). The
 * reviews, the content count and the plans are the only data here and change rarely;
 * serving a ready-made page from Vercel's edge cuts the server response time
 * PageSpeed weighs heavily.
 */
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  // The same wording as the English homepage, translated (lib/seo/home-metadata.ts).
  return {
    title: { absolute: HOME_META[locale].title },
    description: HOME_META[locale].description,
    ...publicPageMetadata("/", { locale }),
  };
}

export default async function LocalisedHomePage({
  params,
}: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();

  const [plans, testimonials, contentCount, customerStories, imageStudio, trusted] = await Promise.all([
    listPlansForPrebuiltPage(),
    listPublishedTestimonials(),
    countContentCreated(),
    customerStoriesSection(locale),
    // The Image Studio card's figures and note, as edited in Admin -> Success stories -> Image Studio.
    getImageStudioCard(locale),
    // How many businesses the Network lists, and the logos picked in Admin -> Trusted logos.
    trustedBusinesses(),
  ]);
  // The Free card's launch counter; optional, so a failed read only leaves it out.
  const freeCounter = await getFreePlanCounter().catch(() => null);
  // What the card says Free includes. Turning the switch rebuilds this page at once (lib/admin/free-plan.ts setFreeFlowEnabled).
  const freeFlow = await freeFlowEnabled();
  // Keeps every in-page link inside the reader's language.
  const href = (path: string) => localePath(locale, path);
  const offer = repgetOfferEnabled();

  return (
    <>
      {/* The English homepage's structured data, in this language (organization-schema.tsx). */}
      <OrganizationSchema siteUrl={siteUrl()} plans={plans} offer={offer} locale={locale} />
      <HomePageSections
        locale={locale}
        href={href}
        testimonials={testimonials}
        contentCount={contentCount}
        trusted={trusted}
        plans={plans}
        customerStories={customerStories}
        imageStudio={imageStudio}
        freeCounter={freeCounter}
        freeFlow={freeFlow}
        offer={offer}
      />
    </>
  );
}
