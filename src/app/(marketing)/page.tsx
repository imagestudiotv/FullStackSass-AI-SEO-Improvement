import type { Metadata } from "next";

import { listPlansForPrebuiltPage } from "@/lib/billing";
import { freeFlowEnabled } from "@/lib/plans/free-flow-server";
import { getFreePlanCounter } from "@/lib/plans/free-plan-server";
import { countContentCreated } from "@/lib/marketing/content-count";
import { trustedBusinesses } from "@/lib/marketing/trusted-businesses";
import { listPublishedTestimonials } from "@/lib/marketing/testimonials-db";
import { HomePageSections } from "./home-page";
import { OrganizationSchema } from "./organization-schema";
import { siteUrl as canonicalSiteUrl } from "@/lib/site-url";
import { HOME_META } from "@/lib/seo/home-metadata";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { customerStoriesSection } from "@/lib/success-stories/stories";
import { getImageStudioCard } from "@/lib/success-stories/image-studio-read";
import { repgetOfferEnabled } from "@/lib/billing/repget-offer";

/**
 * Marketing homepage, following the supplied landing design.
 *
 * Renders the same sections as the localised versions, from the same
 * composition — see home-page.tsx. English keeps unprefixed paths, so its
 * href builder returns the path unchanged.
 */

/**
 * Built ahead and refreshed in the background at most hourly, instead of on
 * every visit (client's launch review, 2026-10-03: mobile PageSpeed). Plan
 * prices are the only data here and change rarely; serving a ready-made page
 * from Vercel's edge cuts the server response time PageSpeed weighs heavily.
 * See listPlansForPrebuiltPage for how a build without a database, and a
 * database that fails, are each handled.
 */
export const revalidate = 3600;

/**
 * The homepage's own title, description, canonical and og:url.
 *
 * It had none, so it inherited the root layout's: the title was the bare
 * word "RepGet" and the description an old one-liner - which is what Google
 * showed for the site's most important page. The wording, in every language,
 * is in lib/seo/home-metadata.ts (client, 2026-11-13).
 *
 * `absolute` because the root layout's template appends "| RepGet" to every
 * title, and this one already ends with it.
 */
export const metadata: Metadata = {
  title: { absolute: HOME_META.en.title },
  description: HOME_META.en.description,
  ...publicPageMetadata("/"),
};

export default async function HomePage() {
  const [plans, testimonials, contentCount, customerStories, imageStudio, trusted] = await Promise.all([
    listPlansForPrebuiltPage(),
    listPublishedTestimonials(),
    countContentCreated(),
    customerStoriesSection("en"),
    // The Image Studio card's figures and note, as edited in Admin -> Success stories -> Image Studio.
    getImageStudioCard("en"),
    // How many businesses the Network lists, and the logos picked in Admin -> Trusted logos.
    trustedBusinesses(),
  ]);
  // The Free card's launch counter; optional, so a failed read only leaves it out.
  const freeCounter = await getFreePlanCounter().catch(() => null);
  // What the card says Free includes. Turning the switch rebuilds this page at once (lib/admin/free-plan.ts setFreeFlowEnabled).
  const freeFlow = await freeFlowEnabled();
  // English is unprefixed; the localised pages pass a prefixing builder.
  const href = (path: string) => path;

  /**
   * Matches the metadataBase in the root layout, which falls back to the
   * production domain rather than localhost so a missing variable cannot
   * publish structured data pointing at a developer machine.
   */
  const siteUrl = canonicalSiteUrl();
  // The REPGET launch price: the pricing cards and the structured data quote what checkout charges.
  const offer = repgetOfferEnabled();

  return (
    <>
      <OrganizationSchema siteUrl={siteUrl} plans={plans} offer={offer} />
      <HomePageSections
        locale="en"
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
