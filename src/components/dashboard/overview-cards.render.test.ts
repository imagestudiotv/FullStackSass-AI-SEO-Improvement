import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { DashboardOverview } from "@/lib/dashboard/overview";
import { getMessages } from "@/lib/i18n/messages";
import { CONTENT_COPY } from "@/lib/i18n/content-improvements";
import { AuthorityCard, TodaysArticleCard, WinsCard } from "./overview-cards";

vi.stubGlobal("React", React);

describe("today's research review notice", () => {
  it.each(["en", "es", "fr", "it", "de", "ro"] as const)("explains the hold in %s instead of inviting publication", locale => {
    const overview = {
      websiteId: "site",
      todaysArticle: { ok: true, data: {
        id: "article", title: "A draft to check", state: "awaiting_research_review",
        imageUrl: null, publishedUrl: null, targetKeyword: null,
        volume: null, difficulty: null, intent: null, plannedFor: null,
      } },
    } as DashboardOverview;
    const t = getMessages(locale).app.reports;
    const html = renderToStaticMarkup(React.createElement(TodaysArticleCard, { overview, t, locale }));
    expect(html).toContain(CONTENT_COPY[locale].held);
    expect(html).toContain(CONTENT_COPY[locale].reviewHelp);
    expect(html).not.toContain(t.stDraftHelp);
    expect(html).toContain("/websites/site/articles/article");
  });
});

describe("the link beside Published on the dashboard's article (client, 19 Dec 2026)", () => {
  const card = (state: string, publishedUrl: string | null) =>
    renderToStaticMarkup(React.createElement(TodaysArticleCard, {
      overview: { websiteId: "site", todaysArticle: { ok: true, data: { id: "a", title: "T", state, imageUrl: null, publishedUrl, targetKeyword: null, volume: null, difficulty: null, intent: null, plannedFor: null } } } as DashboardOverview,
      t: getMessages("en").app.reports,
      locale: "en",
    }));

  it("is the live article's address, never a draft's", () => {
    const url = "https://shop.test/blog/a/";
    expect(card("published", url)).toContain(`href="${url}" target="_blank"`);
    expect(card("draft", url)).not.toContain(url);
    expect(card("published", null)).toContain("Link not available");
  });
});

describe("the Home Backlinks card", () => {
  const t = getMessages("en").app.reports;
  const card = (active: number[]) => {
    const overview = {
      websiteId: "site",
      ownerView: true,
      credits: { available: 0 },
      backlinks: { ok: true, data: { own: null, received: { verified: active.some((n) => n > 0) ? 1 : 0 } } },
      history: { ok: true, data: { undated: 0, points: active.map((n, i) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, active: n })) } },
    } as unknown as DashboardOverview;
    return renderToStaticMarkup(React.createElement(AuthorityCard, { overview, t, locale: "en" }));
  };

  it("explains a month without links instead of drawing a flat line of zeros (outside review, 2026-11-27)", () => {
    const html = card(Array(30).fill(0));
    expect(html).toContain(t.noBacklinksYet.replace(/'/g, "&#x27;"));
    expect(html).toContain("href=\"/websites/site/backlinks\"");
    expect(html).not.toContain(t.chartActiveLinks);
  });

  it("still charts the links once there is one", () => {
    const html = card([0, 0, 1, 1]);
    expect(html).not.toContain(t.noBacklinksYet.replace(/'/g, "&#x27;"));
  });
});

describe("the 7-day wins (client, 2026-12-12: every row said \"First published to your website this week\")", () => {
  const winsOf = (items: unknown[]) =>
    ({
      websiteId: "site",
      wins: { ok: true, data: { from: new Date("2026-12-04T00:00:00Z"), to: new Date("2026-12-11T00:00:00Z"), items } },
    }) as unknown as DashboardOverview;

  it("says when each article went live, and by RepGet when its delivery did", () => {
    const t = getMessages("en").app.reports;
    const html = renderToStaticMarkup(
      React.createElement(WinsCard, {
        overview: winsOf([
          { kind: "published", title: "Delivered", at: new Date("2026-12-09T10:00:00Z"), href: "/a", byRepget: true },
          { kind: "published", title: "Found", at: new Date("2026-12-08T10:00:00Z"), href: "/b", byRepget: false },
        ]),
        t,
        locale: "en",
      }),
    );
    expect(html).toContain("Live since Wed 9 Dec · published by RepGet");
    expect(html).toContain("Live since Tue 8 Dec</time>");
    expect(html).toContain('dateTime="2026-12-09T10:00:00.000Z"');
    expect(html).not.toContain(t.winPublishedDetail);
  });

  it.each(["es", "fr", "it", "de", "ro"] as const)("is translated in %s", (locale) => {
    const html = renderToStaticMarkup(
      React.createElement(WinsCard, {
        overview: winsOf([{ kind: "published", title: "X", at: new Date("2026-12-09T10:00:00Z"), href: "/a", byRepget: true }]),
        t: getMessages(locale).app.reports,
        locale,
      }),
    );
    expect(html).not.toContain("Live since");
    expect(html).not.toContain("published by RepGet");
  });
});
