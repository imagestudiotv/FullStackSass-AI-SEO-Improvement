"use client";

import type { ReactNode } from "react";

import type { ComposeFields, ComposeFormat } from "@/lib/club/compose-fields";
import { cleanKindLink, cleanOpenTo, opportunityTheme, parseTrend } from "@/lib/club/post-kinds";
import { backgroundCss, type PostImage } from "@/lib/club/post-rules";
import { firstPicture } from "@/lib/club/post-video";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { format as fill } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import type { ComposeAuthor } from "./compose-modal";
import type { PhotoTile } from "./compose-photos";
import { Icon } from "./icon";
import { GrowthFeature, IntroFeature, LaunchFeature, OpportunityFeature } from "./post-feature";
import { PostGallery } from "./post-gallery";
import { TaggedNames } from "./post-tags";

/**
 * The post window's live preview (16 Dec 2026 design richPost): the post as
 * the feed will draw it, with the design's words where nothing is typed
 * yet. Nothing in it can be clicked but a video's controls.
 */
export function ComposePreview({
  locale,
  format,
  fields,
  author,
  photos,
  picture,
  video,
}: {
  locale: Locale;
  format: ComposeFormat;
  fields: ComposeFields;
  /** Null for a visitor. */
  author: ComposeAuthor | null;
  photos: PhotoTile[];
  picture: PhotoTile[];
  /** `cover`: the chosen cover's picture; null: the automatic one. */
  video: { preview: string | null; name: string | null; cover: string | null } | null;
}) {
  const feed = FEED_COPY[locale];
  const name = author?.name ?? feed.composer.yourProfile;
  return (
    <article className="panel post n17-preview-post">
      <div className="post-body">
        <div className="row post-head">
          {author ? (
            <Avatar name={author.name} handle={author.handle} logoUrl={author.logoUrl} />
          ) : (
            <span className="avatar guest-avatar">
              <Icon name="user" />
            </span>
          )}
          <div className="grow">
            <div className="post-author">
              {name}
              <TaggedNames tags={(fields.tags ?? []).map((tag) => ({ id: tag.id, handle: "", businessName: tag.name }))} locale={locale} link={false} />
            </div>
            <div className="post-meta">
              {author ? <span className="post-meta-handle">@{author.handle}</span> : null}
              <span>
                {author ? " · " : ""}
                {DEC17_FEED_COPY[locale].preview.when}
              </span>
            </div>
          </div>
          <span className="chip neutral">{feed.card.you}</span>
        </div>
        <PreviewBody locale={locale} format={format} fields={fields} name={name} photos={photos} picture={picture} video={video} />
      </div>
      <div className="post-footer" aria-hidden="true">
        <span className="post-action">
          <Icon name="up" /> 0
        </span>
        <span className="post-action">
          <Icon name="message" /> 0
        </span>
        <span className="post-action">
          <Icon name="eye" /> 0
        </span>
        <span className="grow" />
        <span className="post-action">
          <Icon name="share" />
        </span>
        <span className="post-action">
          <Icon name="bookmark" />
        </span>
      </div>
    </article>
  );
}

/** A tile as the gallery draws it; a video (22 Dec 2026) with its still once stored, else from the file itself. */
const tileImage = (tile: PhotoTile): PostImage =>
  tile.video
    ? { url: tile.image?.url ?? tile.preview, thumbUrl: tile.image?.thumbUrl ?? null, width: tile.image?.width ?? null, height: tile.image?.height ?? null, alt: tile.alt || null, kind: "video" }
    : { url: tile.preview, thumbUrl: null, width: tile.image?.width ?? null, height: tile.image?.height ?? null, alt: tile.alt || null };

function PreviewBody({ locale, format, fields, name, photos, picture, video }: { locale: Locale; format: ComposeFormat; fields: ComposeFields; name: string; photos: PhotoTile[]; picture: PhotoTile[]; video: { preview: string | null; name: string | null; cover: string | null } | null }) {
  const copy = DEC17_FEED_COPY[locale];
  const words = copy.preview;
  const body = fields.text.trim();
  const title = fields.title.trim();
  const text = (empty: string): ReactNode => <p className="post-text">{body || empty}</p>;
  switch (format) {
    case "background":
      return (
        <div className="post-visual">
          <div className="post-background-card social-bg-post" style={{ background: backgroundCss(fields.background) ?? undefined }}>
            <div className="bg-copy">{body || words.statement}</div>
          </div>
        </div>
      );
    case "photo":
      return (
        <>
          {text(words.caption)}
          {photos.length ? (
            <div inert>
              <PostGallery images={photos.map(tileImage)} copy={DEC12_NETWORK_COPY[locale].gallery} fallbackAlt={FEED_COPY[locale].composer.selectedPhoto} media={DEC22_NETWORK_COPY[locale].media} />
            </div>
          ) : (
            <div className="n17-feature">
              <p>{words.photo}</p>
            </div>
          )}
        </>
      );
    case "video":
      return (
        <>
          {text(words.caption)}
          {video?.preview ? (
            <div className="post-visual">
              <video className="feed-video" src={video.cover ? video.preview : firstPicture(video.preview)} poster={video.cover ?? undefined} controls playsInline preload="metadata" />
            </div>
          ) : (
            <div className="n17-feature">
              <p>{video?.name ?? words.video}</p>
            </div>
          )}
        </>
      );
    case "intro":
      return <IntroFeature locale={locale} title={title || fill(words.intro, { name })} text={text(words.text)} openTo={cleanOpenTo([fields.openTo])} profileHref={null} />;
    case "opportunity":
      return (
        <OpportunityFeature
          locale={locale}
          title={title || words.opportunity}
          text={text(words.opportunityText)}
          category={DEC17_OPPORTUNITIES_COPY[locale].categories[fields.category]}
          theme={opportunityTheme(fields.category)}
          location={fields.location.trim() || null}
          image={fields.visual === "custom" && picture[0] ? tileImage(picture[0]) : null}
        />
      );
    case "launch":
      return <LaunchFeature locale={locale} title={title || words.launch} text={text(words.text)} link={null} />;
    case "growth":
      return (
        <div inert>
          {body ? <p className="post-text">{body}</p> : null}
          <GrowthFeature
            locale={locale}
            title={title || words.growth}
            details={{
              period: fields.period.trim(),
              metrics: [
                { name: fields.metric1.trim() || fill(words.metric, { n: 1 }), value: fields.value1.trim() || "-" },
                ...(fields.metric2.trim() || fields.value2.trim() ? [{ name: fields.metric2.trim() || fill(words.metric, { n: 2 }), value: fields.value2.trim() || "-" }] : []),
              ],
              trend: parseTrend(fields.trend) ?? [],
              source: fields.source.trim() || words.source,
            }}
            link={cleanKindLink(fields.link)}
          />
        </div>
      );
    case "poll": {
      const options = fields.options.map((option) => option.trim());
      const shown = options.map((option, index) => option || (index < 2 ? fill(copy.fields.option, { n: index + 1 }) : "")).filter(Boolean);
      return (
        <div className="n17-feature n17-poll">
          <span className="n17-feature-label">{copy.cards.poll}</span>
          <h2>{body || words.poll}</h2>
          <div className="poll-choices">
            {shown.map((option, index) => (
              <span key={index} className="poll-choice">
                {option}
              </span>
            ))}
          </div>
        </div>
      );
    }
    default:
      return text(words.post);
  }
}
