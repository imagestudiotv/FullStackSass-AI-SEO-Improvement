import type { PlanRow } from "@/lib/billing-shared";
import type { Locale } from "@/lib/i18n/config";
import type { Testimonial } from "@/lib/marketing/testimonials";
import type { TrustedBusinesses } from "@/lib/marketing/trusted-businesses";
import styles from "./_home/home.module.css";
import { RevealRoot } from "./_home/reveal";
import type { ImageStudioCardData } from "@/lib/success-stories/image-studio-read";
import type { HomeCustomerStory } from "./_home/sections/customer-stories";
import { AiVisibility } from "./_home/sections/ai-visibility";
import { ArticleShowcase } from "./_home/sections/article-showcase";
import { Compare } from "./_home/sections/compare";
import { CopilotBand } from "./_home/sections/copilot-band";
import { Engines } from "./_home/sections/engines";
import { Faq } from "./_home/sections/faq";
import { Features } from "./_home/sections/features";
import { FinalCta } from "./_home/sections/final-cta";
import { Founder } from "./_home/sections/founder";
import { Hero } from "./_home/sections/hero";
import { IntegrationsWall } from "./_home/sections/integrations-wall";
import { Meet } from "./_home/sections/meet";
import { NetworkShowcase } from "./_home/sections/network-showcase";
import { Pricing } from "./_home/sections/pricing";
import { Reviews } from "./_home/sections/reviews";
import { Ribbon } from "./_home/sections/ribbon";
import { Steps } from "./_home/sections/steps";
import { SuccessStories } from "./_home/sections/success-stories";
import { Trusted } from "./_home/sections/trusted";
import { VideoSection } from "./_home/sections/video";
import { WhyChoose } from "./_home/sections/why-choose";
import type { SectionProps } from "./_home/types";

/**
 * The homepage's sections, in order - ONE list for every language.
 *
 * The English page and the localised ones render this same composition, so a
 * section moved here moves in every language.
 *
 * The order and the look are the client's step-34 design (2026-12-08,
 * repget-step-34-graphite-backlink.html): the hero with its docking channel
 * tiles, pinned together with the platform ribbon (a real count of what
 * RepGet has made); the businesses on the Network (2026-12-19, a real count
 * and the logos picked in Admin -> Trusted logos); "Meet RepGet." and the
 * five tools' "Top features"; then (client, 22 Dec 2026: moved up to grab
 * attention in seconds) the walkthrough video; the three steps to start
 * (pinned on a desktop); the integrations; pricing with the Grow + Visibility
 * offer; three published articles (2026-12-19); then, in their earlier order,
 * AI Visibility; Why choose RepGet?; the growth engines; Network and Backlink
 * Exchange; the Growth Copilot band with the real guest Copilot; how RepGet
 * compares (today's Grow price); two success stories; the founder; what
 * customers say (only when there are published reviews); questions, and the
 * closing call.
 *
 * The header, the footer and the live chat come from the marketing layout,
 * as on every public page.
 */
export function HomePageSections({
  locale,
  href,
  testimonials,
  contentCount,
  trusted = null,
  plans,
  customerStories = null,
  imageStudio = null,
  offer = false,
}: {
  locale: Locale;
  /** Builds locale-aware paths: unchanged on English, prefixed elsewhere. */
  href: (path: string) => string;
  /**
   * The PUBLISHED testimonials from Admin -> Testimonials
   * (lib/marketing/testimonials-db.ts), for the reviews section. None
   * published means no reviews section.
   */
  testimonials: Testimonial[];
  /** Articles, posts and videos really made (lib/marketing/content-count.ts); null hides the counter. */
  contentCount: number | null;
  /** The Network's count of businesses and the picked logos (lib/marketing/trusted-businesses.ts); null hides the section. */
  trusted?: TrustedBusinesses | null;
  /** The plans on sale (lib/billing.ts), which the pricing section shows. */
  plans: PlanRow[];
  /** The customer stories, Image Studio first (lib/success-stories/stories.ts customerStoriesSection); null hides the section. */
  customerStories?: { stories: HomeCustomerStory[]; viewAllHref: string } | null;
  /** The Image Studio card's figures and note, as edited in Admin (lib/success-stories/image-studio-read.ts getImageStudioCard); null hides the success stories. */
  imageStudio?: ImageStudioCardData | null;
  /** Whether the REPGET launch price is on (REPGET_OFFER_ENABLED), so the pricing cards show what /pricing and checkout charge. */
  offer?: boolean;
}) {
  const props: SectionProps = { locale, href };

  return (
    <div className={styles.page}>
      <RevealRoot />
      <Hero {...props}>
        <Ribbon {...props} contentCount={contentCount} />
      </Hero>
      {trusted ? <Trusted locale={locale} trusted={trusted} /> : null}
      <Meet {...props} />
      <Features {...props} />
      {/* Client, 22 Dec 2026: the video, the three steps, the integrations, the plans and the published articles come right after the features. */}
      <VideoSection {...props} />
      <Steps {...props} />
      <IntegrationsWall {...props} />
      <Pricing {...props} plans={plans} offer={offer} />
      {/* Real published articles (2026-12-19). */}
      <ArticleShowcase locale={locale} />
      <AiVisibility {...props} />
      <WhyChoose {...props} />
      <Engines {...props} />
      <NetworkShowcase {...props} />
      {/* The Growth Copilot band (2026-12-08) with the real guest Copilot, where the Copilot section was: its anchor stays. */}
      <CopilotBand {...props} />
      <Compare {...props} plans={plans} offer={offer} />
      {/* Two success stories (2026-12-08): Image Studio, its figures from Admin, and Dumitru. */}
      {imageStudio ? <SuccessStories {...props} imageStudio={imageStudio} stories={customerStories?.stories ?? []} /> : null}
      <Founder {...props} />
      <Reviews {...props} testimonials={testimonials} />
      <Faq {...props} />
      <FinalCta {...props} />
    </div>
  );
}
