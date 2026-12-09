"use client";

import Link from "next/link";
import { useId } from "react";

import { ChannelIcon, type ChannelIconName, type FeatureIconName } from "@/components/site-icons";
import type { Locale } from "@/lib/i18n/config";
import type { SiteMenuCopy } from "@/lib/i18n/home/site-menu";
import type { SiteChrome } from "@/lib/i18n/site-chrome";

import styles from "./site-header.module.css";

/**
 * What the header's Integrations menu shows (client's design, 2026-11-03,
 * kept by the 2026-12-08 one): the channels RepGet creates for and the
 * website/data connections; and where the Features menu's five tools lead.
 * (The 2026-11-03 five-tool showcase with its "demo preview" windows gave way
 * to the 2026-12-08 design's simpler list, drawn in marketing-nav.tsx.)
 *
 * The menu is ONE piece of markup that the header places either in its
 * desktop menu or, at 1100px and below, in the phone menu's section - as the
 * design moves it - so ids are never duplicated and the selected channel
 * survives the move (the state lives in marketing-nav.tsx).
 *
 * BEFORE A MENU IS ABOUT TO OPEN, ONLY ITS LINKS AND WORDS ARE DRAWN. Crawlers
 * read those exactly as before. The icons (`awake`) and each channel's line
 * (`drawings`, whose words load separately) wait for a visitor about to open
 * it.
 *
 * The words come from the server with the rest of the header's
 * (lib/i18n/site-chrome.ts: `menu` and `site`); destinations and marks live
 * here.
 */
export type MegaMenuCopy = SiteChrome[Locale]["menu"];
export type SiteCopy = SiteChrome[Locale]["site"];

/** The design's class names, through the CSS module. */
export const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

/**
 * The five tools (lib/marketing/product-tools.ts: Articles, Backlinks, AI
 * Visibility, Social, Website Health - client, 2026-11-27), in the copy's
 * order, and where each one's heading leads. The "Growth" tab went with the
 * single count: Growth Copilot runs the five and is not a tool of its own.
 *
 * Only pages that exist. Four tools have a page of their own (/ai-blog-writer
 * for Articles since 2026-11-27, /audit for Website Health, /backlinks,
 * /rank-on-chatgpt). Social points at its part of /features, with the
 * dashboard recordings, rather than an address made up to fill the menu.
 * The menu's "Explore all features" leads to /features itself. The menu's
 * words for each are lib/i18n/frame/site-frame.ts `featuresMenu.tools`, in
 * this order.
 */
export const FEATURE_TOOLS: { key: Exclude<FeatureIconName, "arrow">; href: string }[] = [
  { key: "content", href: "/ai-blog-writer" },
  { key: "backlinks", href: "/backlinks" },
  { key: "ai", href: "/rank-on-chatgpt" },
  { key: "social", href: "/features#social" },
  { key: "seo", href: "/audit" },
];

type ChannelKey = keyof SiteMenuCopy["channels"];
export type Channel = {
  key: ChannelKey;
  name: string;
  icon: ChannelIconName;
  /** The design's brand tile class. */
  tile: string;
  /** A public setup guide, when there is one: the entry links to it. */
  guide?: string;
};

/**
 * The social channels RepGet really works with, in the design's order and
 * three columns: Opportunities' platforms (lib/social/platforms.ts) and the
 * Videos page's (lib/video/formats.ts). The design also drew Google Business
 * Profile, which the product does not connect to, so it is not listed (the
 * pill said "12 platforms"). Each one's footer line says what RepGet does
 * there. None has a public page of its own, so each previews its line in the
 * menu's footer rather than linking anywhere.
 */
export const SOCIAL_PLATFORMS: Channel[] = [
  { key: "instagram", name: "Instagram", icon: "ig", tile: "instagram" },
  { key: "facebook", name: "Facebook", icon: "fb", tile: "facebook" },
  { key: "tiktok", name: "TikTok", icon: "tiktok", tile: "tiktok" },
  { key: "linkedin", name: "LinkedIn", icon: "linkedin", tile: "linkedin" },
  { key: "x", name: "X (Twitter)", icon: "x", tile: "x-twitter" },
  { key: "youtube", name: "YouTube", icon: "youtube", tile: "youtube" },
  { key: "threads", name: "Threads", icon: "threads", tile: "threads" },
  { key: "pinterest", name: "Pinterest", icon: "pinterest", tile: "pinterest" },
  { key: "bluesky", name: "Bluesky", icon: "bluesky", tile: "bluesky" },
  { key: "reddit", name: "Reddit", icon: "reddit", tile: "reddit" },
  { key: "quora", name: "Quora", icon: "quora", tile: "quora" },
];

/**
 * Website and data connections. Each publishing target links to its setup
 * guide (lib/publishing/docs.ts); WordPress goes to the plugin guide, the
 * first and recommended of its two. Search Console and Analytics are
 * connected inside the app and have no public guide, so they only preview.
 */
export const SITE_CONNECTIONS: Channel[] = [
  { key: "wordpress", name: "WordPress", icon: "wordpress", tile: "wordpress", guide: "/docs/integrations/wordpress-plugin" },
  { key: "shopify", name: "Shopify", icon: "shopify", tile: "shopify", guide: "/docs/integrations/shopify" },
  { key: "webflow", name: "Webflow", icon: "webflow", tile: "webflow", guide: "/docs/integrations/webflow" },
  { key: "wix", name: "Wix", icon: "wix", tile: "wix", guide: "/docs/integrations/wix" },
  { key: "ghost", name: "Ghost", icon: "ghost", tile: "ghost", guide: "/docs/integrations/ghost" },
  { key: "webhook", name: "Webhooks", icon: "webhook", tile: "webhook", guide: "/docs/integrations/webhook" },
  { key: "searchconsole", name: "Search Console", icon: "gsc", tile: "searchconsole" },
  { key: "analytics", name: "Analytics", icon: "analytics", tile: "analytics" },
];

/** The Integrations menu's "Explore RepGet": the setup guides. */
export const INTEGRATIONS_HREF = "/docs/integrations";

/** "{n} platforms" with the real count, so the pill cannot drift from the list. */
export function countLabel(template: string, count: number) {
  return template.replace("{n}", String(count));
}

/* ------------------------------------------------------------------ */
/* Integrations                                                        */
/* ------------------------------------------------------------------ */

/**
 * The channels and connections. Hovering shows an entry is live; clicking
 * or focusing one says what RepGet does with it in the footer, as in the
 * design. Connections with a public setup guide are links to it.
 */
export function IntegrationsShowcase({
  menu,
  site,
  href,
  selected,
  awake,
  drawings,
  onSelect,
  onNavigate,
}: {
  menu: MegaMenuCopy;
  site: SiteCopy;
  href: (path: string) => string;
  selected: ChannelKey | null;
  /** A menu is about to open: draw the icons. */
  awake: boolean;
  /** Each channel's line, once loaded. */
  drawings: SiteMenuCopy | null;
  onSelect: (key: ChannelKey) => void;
  onNavigate: () => void;
}) {
  const base = useId();
  const current = [...SOCIAL_PLATFORMS, ...SITE_CONNECTIONS].find((channel) => channel.key === selected);

  const entry = (channel: Channel) => {
    const inner = (
      <>
        <span className={c(`icon-box ${channel.tile}`)}>{awake ? <ChannelIcon name={channel.icon} /> : null}</span>
        <span className={c("name")}>{channel.name}</span>
        {awake ? <ChannelIcon name="arrow" className={c("entry-arrow")} /> : null}
      </>
    );
    const className = c(`entry${channel.key === selected ? " selected" : ""}`);
    const preview = () => onSelect(channel.key);
    return channel.guide ? (
      <Link prefetch={false}
        key={channel.key}
        href={href(channel.guide)}
        className={className}
        onFocus={preview}
        onClick={() => {
          preview();
          onNavigate();
        }}
      >
        {inner}
      </Link>
    ) : (
      <button key={channel.key} type="button" className={className} onFocus={preview} onClick={preview}>
        {inner}
      </button>
    );
  };

  return (
    <div className={c("rgint")}>
      <div className={c("mega-body")}>
        <div role="group" aria-labelledby={`${base}-social`} className={c("social-area")}>
          <div id={`${base}-social`} className={c("area-head")}>
            {menu.socialHead} <span className={c("count-pill")}>{countLabel(menu.platforms, SOCIAL_PLATFORMS.length)}</span>
          </div>
          <p className={c("area-sub")}>{menu.socialSub}</p>
          <div className={c("social-grid")}>{SOCIAL_PLATFORMS.map(entry)}</div>
        </div>
        <div role="group" aria-labelledby={`${base}-site`} className={c("connections-area")}>
          <div id={`${base}-site`} className={c("area-head")}>
            {menu.siteHead} <span className={c("count-pill")}>{countLabel(menu.connections, SITE_CONNECTIONS.length)}</span>
          </div>
          <p className={c("area-sub")}>{menu.siteSub}</p>
          <div className={c("connections-grid")}>{SITE_CONNECTIONS.map(entry)}</div>
        </div>
      </div>
      <div aria-live="polite" className={c("mega-footer")}>
        <div className={c("footer-left")}>
          <span className={c("sparkle-box")}>{awake ? <ChannelIcon name="spark" /> : null}</span>
          <div>
            <p className={c("footer-title")}>{current ? current.name : menu.footerTitle}</p>
            <p className={c("footer-detail")}>{current ? (drawings?.channels[current.key] ?? menu.footerBody) : menu.footerBody}</p>
          </div>
        </div>
        <div aria-hidden="true" className={c("footer-mode")}>
          {site.modes.map((mode) => (
            <span key={mode} className={c("mode-chip")}>
              {mode}
            </span>
          ))}
        </div>
        <Link prefetch={false} href={href(INTEGRATIONS_HREF)} onClick={onNavigate} className={c("footer-cta")}>
          {menu.explore} {awake ? <ChannelIcon name="arrow" /> : null}
        </Link>
      </div>
    </div>
  );
}
