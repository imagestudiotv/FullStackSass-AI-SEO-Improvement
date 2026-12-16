import Link from "next/link";
import type { ReactNode } from "react";

import { POST_TEXT_LINK_REL } from "@/lib/club/linkify";
import { trendPoints, type GrowthDetails, type OpenToKey, type OpportunityTheme } from "@/lib/club/post-kinds";
import { fitWithin, POST_IMAGE_MAX_WIDTH, POST_IMAGE_THUMB_EDGE, type PostImage } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format } from "@/lib/i18n/format";

import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";

import "./network-feed17.css";

/**
 * The cards of a post with its own layout (16 Dec 2026 design .post-feature,
 * .feature-growth, .opp-editorial): a business introduction, an opportunity,
 * a launch and a growth story. The feed, the post's page and the post
 * window's live preview draw the same card; `text` is the post's text as the
 * place shows it ("See more" in a list, whole on its page, plain in the
 * preview), and the buttons come from the place too.
 */

function Arrow() {
  return <Icon name="arrow" className="sm" />;
}

export function IntroFeature({ locale, title, text, openTo, profileHref, connect }: { locale: Locale; title: string; text: ReactNode; openTo: readonly OpenToKey[]; /** Null: not a link (the preview). */ profileHref: string | null; connect?: ReactNode }) {
  const copy = DEC17_FEED_COPY[locale];
  return (
    <div className="n17-feature n17-intro">
      <span className="n17-feature-label">{copy.cards.intro}</span>
      <h2>{title}</h2>
      {text}
      {openTo.length ? <p className="n17-feature-note">{format(copy.cards.openTo, { list: openTo.map((key) => copy.openTo[key]).join(", ") })}</p> : null}
      <div className="n17-feature-actions">
        {profileHref ? (
          <Link className="btn primary" href={profileHref}>
            {copy.cards.discover} <Arrow />
          </Link>
        ) : (
          <span className="btn primary">
            {copy.cards.discover} <Arrow />
          </span>
        )}
        {connect}
      </div>
    </div>
  );
}

export function LaunchFeature({ locale, title, text, link, rel }: { locale: Locale; title: string; text: ReactNode; link: string | null; rel?: string }) {
  const copy = DEC17_FEED_COPY[locale].cards;
  const label = (
    <>
      {copy.explore} <Arrow />
    </>
  );
  return (
    <div className="n17-feature">
      <span className="n17-feature-label">
        <EngageIcon name="rocket" className="sm" /> {copy.launch}
      </span>
      <h2>{title}</h2>
      {text}
      <div className="n17-feature-actions">
        {link ? (
          <a className="btn" href={link} target="_blank" rel={rel ?? POST_TEXT_LINK_REL}>
            {label}
          </a>
        ) : (
          <span className="btn">{label}</span>
        )}
      </div>
    </div>
  );
}

/** The member's own numbers: what they typed, marked as reported by them, and a line only of the values they entered. */
export function GrowthFeature({ locale, title, details, link, rel }: { locale: Locale; title: string; details: GrowthDetails; link: string | null; rel?: string }) {
  const copy = DEC17_FEED_COPY[locale].cards;
  const points = trendPoints(details.trend);
  return (
    <div className="n17-growth">
      <div className="n17-growth-eyebrow">{details.period ? format(copy.growthPeriod, { period: details.period }) : copy.growth}</div>
      <h2>{title}</h2>
      <div className="n17-growth-numbers">
        {details.metrics.map((metric, index) => (
          <div key={index}>
            <strong>{metric.value}</strong>
            <span>{metric.name}</span>
          </div>
        ))}
      </div>
      {points ? (
        <svg viewBox="0 0 400 64" className="n17-growth-chart" preserveAspectRatio="none" role="img" aria-label={`${copy.chart}: ${details.trend.join(", ")}`}>
          <path d="M0 16H400M0 32H400M0 48H400" stroke="#34373d" strokeDasharray="3 4" />
          <polygon points={`0 64 ${points} 400 64`} fill="#75d79d" opacity=".1" />
          <polyline points={points} fill="none" stroke="#75d79d" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}
      <div className="n17-growth-foot">
        <span>{format(copy.reported, { source: details.source })}</span>
        {link ? (
          <a href={link} target="_blank" rel={rel ?? POST_TEXT_LINK_REL}>
            {copy.read} <Arrow />
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** The drawing behind an opportunity without a picture (design `themes`). Static markup from the design. */
const ART: Record<OpportunityTheme, string> = {
  signature: '<circle cx="48" cy="60" r="34"/><circle cx="82" cy="60" r="34"/>',
  affiliate: '<path d="M18 94 52 60 74 77 112 27M85 27h27v27"/><circle cx="18" cy="94" r="5"/><circle cx="52" cy="60" r="5"/>',
  service: '<rect x="22" y="23" width="84" height="74" rx="8"/><path d="M22 48h84M48 48v49M62 64h29M62 77h20"/>',
  link: '<rect x="15" y="43" width="65" height="30" rx="15" transform="rotate(-35 48 58)"/><rect x="53" y="43" width="65" height="30" rx="15" transform="rotate(-35 85 58)"/>',
  media: '<path d="M22 52h24l45-24v64L46 68H22zM39 68l9 28h16l-9-24M105 42l12-9M108 60h15M105 78l12 9"/>',
  hiring: '<rect x="20" y="39" width="90" height="65" rx="9"/><path d="M48 39V26h34v13M20 65h90M58 60h14v12H58z"/>',
};

/** The stored photo with its thumbnail for small screens. (Here: this file also renders on the server, where post-gallery.tsx's own cannot be called.) */
function pictureSources(image: PostImage): { src: string; srcSet?: string } {
  if (!image.thumbUrl) return { src: image.url };
  const widthAt = (edge: number) => (image.width && image.height ? fitWithin(image.width, image.height, edge).width : edge);
  return { src: image.url, srcSet: `${image.thumbUrl} ${widthAt(POST_IMAGE_THUMB_EDGE)}w, ${image.url} ${widthAt(POST_IMAGE_MAX_WIDTH)}w` };
}

export function OpportunityFeature({
  locale,
  title,
  text,
  category,
  theme,
  location,
  image,
  closed = false,
  actions,
}: {
  locale: Locale;
  title: string;
  text: ReactNode;
  /** The category's name. */
  category: string;
  theme: OpportunityTheme;
  location: string | null;
  /** The member's own picture; without one the card's drawn design. */
  image?: PostImage | null;
  closed?: boolean;
  actions?: ReactNode;
}) {
  const copy = DEC17_OPPORTUNITIES_COPY[locale].card;
  return (
    <div className="n17-feature n17-opportunity">
      {image ? (
        // Our stored photo, or the chosen file before it is sent.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="n17-opportunity-picture" {...pictureSources(image)} sizes="(max-width: 740px) 92vw, 620px" width={image.width ?? undefined} height={image.height ?? undefined} alt={image.alt || copy.picture} loading="lazy" decoding="async" />
      ) : null}
      <div className={`n17-editorial theme-${theme}`}>
        {image ? null : (
          <span className="n17-editorial-art" aria-hidden="true">
            <svg viewBox="0 0 130 120" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ART[theme] }} />
          </span>
        )}
        <div className="n17-editorial-copy">
          <span className="n17-editorial-label">{category}</span>
          {closed ? <span className="n17-editorial-label closed">{copy.closed}</span> : null}
          <h2>{title}</h2>
          {text}
        </div>
      </div>
      {location ? (
        <div className="n17-opportunity-meta">
          <span>
            <Icon name="pin" className="sm" /> <span className="n17-sr">{copy.location}: </span>
            {location}
          </span>
        </div>
      ) : null}
      {actions ? <div className="n17-feature-actions">{actions}</div> : null}
    </div>
  );
}
