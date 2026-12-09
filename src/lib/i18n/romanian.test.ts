import { BLOG_CONTACT_COPY, TEAM_BADGE_COPY, TOOL_BANNER_COPY } from "@/lib/i18n/blog-page-blocks";
import { ONBOARDING_QUESTIONS_COPY } from "@/lib/i18n/onboarding-questions";
import { describe, expect, it } from "vitest";

import { AUDIT_COPY } from "@/app/(marketing)/audit/copy";
import { AI_CRAWLERS_COPY } from "@/app/(marketing)/tools/ai-crawler-checker/copy";
import { KEYWORD_DENSITY_COPY } from "@/app/(marketing)/tools/keyword-density/copy";
import { LLM_HTML_COPY } from "@/app/(marketing)/tools/llm-html-checker/copy";
import { LLMS_TXT_COPY } from "@/app/(marketing)/tools/llms-txt-generator/copy";
import { META_DESCRIPTION_COPY } from "@/app/(marketing)/tools/meta-description-generator/copy";
import { META_TAGS_COPY } from "@/app/(marketing)/tools/meta-tag-checker/copy";
import { ROBOTS_COPY } from "@/app/(marketing)/tools/robots-checker/copy";
import { SITEMAP_COPY } from "@/app/(marketing)/tools/sitemap-checker/copy";
import { SNIPPET_COPY } from "@/app/(marketing)/tools/snippet-preview/copy";
import { BLOG_CHROME, blogDate, fill } from "@/lib/blog/locale";
import { SPONSORSHIP_COPY } from "@/lib/blog/sponsorship-copy";
import { LIFECYCLE_COPY } from "@/lib/email/lifecycle-copy";
import { FEEDBACK_COPY } from "@/lib/feedback/copy";
import { aiBlogWriterCopy } from "@/lib/i18n/ai-blog-writer";
import { ARTICLE_DELIVERY } from "@/lib/i18n/article-delivery";
import { BILLING_PLANS_COPY } from "@/lib/i18n/billing-plans";
import { blogWriterCopy } from "@/lib/i18n/blog-writer";
import { BUY_CREDITS_COPY } from "@/lib/i18n/buy-credits";
import { CHAT_COPY } from "@/lib/i18n/chat";
import { languageAlternates, LOCALE_NAMES, LOCALES, localePath, PREFIXED_LOCALES, splitLocale } from "@/lib/i18n/config";
import { DAILY_CLAIM_COPY } from "@/lib/i18n/daily-claim";
import { DISCOVER_COPY } from "@/lib/i18n/discover";
import { EARN_COPY } from "@/lib/i18n/earn";
import { EARN_DISCOVER_COPY } from "@/lib/i18n/earn-discover";
import { EARN_SHARE_COPY } from "@/lib/i18n/earn-share";
import { featuresPageCopy } from "@/lib/i18n/features-page";
import { formatDate, formatNumber, plural, pluralForm } from "@/lib/i18n/format";
import { FREE_PLAN_COPY } from "@/lib/i18n/free-plan";
import { growthPlanCopy } from "@/lib/i18n/growth-plan";
import { guestCopilotCopy } from "@/lib/i18n/guest-copilot";
import { faqCopy } from "@/lib/i18n/home/faq";
import { heroCopy } from "@/lib/i18n/home/hero";
import { pricingCopy } from "@/lib/i18n/home/pricing";
import { storyCopy } from "@/lib/i18n/home/story";
import { homeMenuCopy } from "@/lib/i18n/home-redesign";
import { getMessages } from "@/lib/i18n/messages";
import { OPPORTUNITIES_COPY } from "@/lib/i18n/opportunities";
import { QUOTE_CREDITS_COPY, creditsIn } from "@/lib/i18n/quote-credits";
import { socialPostGeneratorCopy } from "@/lib/i18n/social-post-generator";
import { TASKS_COPY } from "@/lib/i18n/tasks";
import { VIDEO_FLOW_COPY } from "@/lib/i18n/videos-flow";
import { VIDEO_LIBRARY_COPY } from "@/lib/i18n/videos-library";
import { VIDEOS_COPY } from "@/lib/i18n/videos";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import { CASE_STUDY_COPY } from "@/lib/marketing/case-study-image-studio";
import { ABOUT_COPY } from "@/lib/marketing/about/copy";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { FUNNEL_COPY } from "@/lib/marketing/website-funnel/copy";
import { WORKSPACE_UI_COPY } from "@/lib/i18n/website-workspace-ui";
import { partnerCopy } from "@/lib/partners/presentation/copy";
import { PAYOUT_STATUS_COPY } from "@/lib/partners/presentation/payout-status-copy";
import { docsUi, integrationDocs } from "@/lib/publishing/docs";
import { HOME_META } from "@/lib/seo/home-metadata";
import { MOVED_PAGE_LOCALES } from "@/lib/seo/moved-pages";
import { TOOLS_COMMON } from "@/lib/tools/i18n/common";

/**
 * Romanian, the sixth language (owner, 2026-12-02: "full language like
 * es/fr/it/de"). Every Record<Locale, ...> already needs a `ro` entry to
 * compile; these check what the compiler cannot: that the Romanian copy has
 * the English copy's shape, comma-below ș/ț rather than the cedilla look-alikes
 * ş/ţ (wrong in Romanian, and they break search and sorting), no English left
 * behind, and Romanian's three plural forms wherever English has two.
 */

const COPIES: [string, (locale: "en" | "ro") => unknown][] = [
  ["messages", getMessages],
  ["blog: tool banner", (l) => TOOL_BANNER_COPY[l]],
  ["blog: contact box", (l) => BLOG_CONTACT_COPY[l]],
  ["blog: team badge", (l) => TEAM_BADGE_COPY[l]],
  ["onboarding questions", (l) => ONBOARDING_QUESTIONS_COPY[l]],
  ["blog chrome", (l) => BLOG_CHROME[l]],
  ["home: hero", heroCopy],
  ["home: story", storyCopy],
  ["home: faq", faqCopy],
  ["home: pricing", pricingCopy],
  ["home: menu", homeMenuCopy],
  ["home: meta", (l) => HOME_META[l]],
  ["features page", featuresPageCopy],
  ["AI blog writer", aiBlogWriterCopy],
  ["growth plan", growthPlanCopy],
  ["guest copilot", guestCopilotCopy],
  ["blog writer tool", blogWriterCopy],
  ["social post generator", socialPostGeneratorCopy],
  ["partners", partnerCopy],
  ["payout status", (l) => PAYOUT_STATUS_COPY[l]],
  ["website creation", (l) => WEBSITE_CREATION_COPY[l]],
  ["website improvements", (l) => WEBSITE_IMPROVEMENTS_COPY[l]],
  ["website funnel", (l) => FUNNEL_COPY[l]],
  ["website project workspace", (l) => WORKSPACE_UI_COPY[l]],
  ["about page", (l) => ABOUT_COPY[l]],
  ["case study", (l) => CASE_STUDY_COPY[l]],
  ["audit", (l) => AUDIT_COPY[l]],
  ["docs ui", docsUi],
  // A translated guide adds a note that the service's own screens are in English (lib/publishing/docs.ts ENGLISH_ADMIN).
  ["docs", (l) => integrationDocs(l).map((doc) => ({ ...doc, note: undefined }))],
  ["tools hub", (l) => TOOLS_COMMON[l]],
  ["robots checker", (l) => ROBOTS_COPY[l]],
  ["sitemap checker", (l) => SITEMAP_COPY[l]],
  ["meta tag checker", (l) => META_TAGS_COPY[l]],
  ["AI crawler checker", (l) => AI_CRAWLERS_COPY[l]],
  ["llms.txt generator", (l) => LLMS_TXT_COPY[l]],
  ["LLM HTML checker", (l) => LLM_HTML_COPY[l]],
  ["snippet preview", (l) => SNIPPET_COPY[l]],
  ["keyword density", (l) => KEYWORD_DENSITY_COPY[l]],
  ["meta description generator", (l) => META_DESCRIPTION_COPY[l]],
  ["emails", (l) => LIFECYCLE_COPY[l]],
  ["feedback", (l) => FEEDBACK_COPY[l]],
  ["sponsorship", (l) => SPONSORSHIP_COPY[l]],
  ["article delivery", (l) => ARTICLE_DELIVERY[l]],
  ["billing plans", (l) => BILLING_PLANS_COPY[l]],
  ["buy credits", (l) => BUY_CREDITS_COPY[l]],
  ["quote credits", (l) => QUOTE_CREDITS_COPY[l]],
  ["free plan", (l) => FREE_PLAN_COPY[l]],
  ["daily claim", (l) => DAILY_CLAIM_COPY[l]],
  ["earn", (l) => EARN_COPY[l]],
  ["earn: share", (l) => EARN_SHARE_COPY[l]],
  ["earn: discover", (l) => EARN_DISCOVER_COPY[l]],
  ["discover", (l) => DISCOVER_COPY[l]],
  ["videos", (l) => VIDEOS_COPY[l]],
  ["videos: flow", (l) => VIDEO_FLOW_COPY[l]],
  ["videos: library", (l) => VIDEO_LIBRARY_COPY[l]],
  ["chat", (l) => CHAT_COPY[l]],
  ["tasks", (l) => TASKS_COPY[l]],
  ["opportunities", (l) => OPPORTUNITIES_COPY[l]],
  ["website projects", (l) => WEBSITE_PROJECT_COPY[l]],
];

type Leaf = { path: string; en: string; ro: unknown };

/** Every English string with the Romanian at the same place; a shape mismatch is reported as a path. */
function pairs(en: unknown, ro: unknown, path = "", out: { leaves: Leaf[]; shape: string[] } = { leaves: [], shape: [] }) {
  if (typeof en === "string") out.leaves.push({ path, en, ro });
  else if (Array.isArray(en)) {
    if (!Array.isArray(ro) || ro.length !== en.length) out.shape.push(`${path} (list of ${en.length})`);
    else en.forEach((item, index) => pairs(item, ro[index], `${path}[${index}]`, out));
  } else if (en && typeof en === "object") {
    if (!ro || typeof ro !== "object") out.shape.push(path);
    else {
      for (const key of Object.keys(en)) pairs((en as Record<string, unknown>)[key], (ro as Record<string, unknown>)[key], `${path}.${key}`, out);
      for (const key of Object.keys(ro)) if (!(key in en)) out.shape.push(`${path}.${key} (extra)`);
    }
  }
  return out;
}

/**
 * Strings that are the same in Romanian on purpose: names of products and
 * services, and labels other languages keep in English too.
 */
const SAME_IN_ROMANIAN = /^(Google Search Console|Google Analytics|Google Search|Partner Network|Growth Copilot|RepGet Copilot|Growth AI Chat Copilot|Acme Marketing|Search Console|Domain Authority|Open Graph|Content Studio|Backlink Builder)$/;

describe.each(COPIES)("Romanian %s", (_name, copyOf) => {
  const { leaves, shape } = pairs(copyOf("en"), copyOf("ro"));

  it("has every English key, list and string, and nothing else", () => {
    expect(shape).toEqual([]);
    expect(leaves.filter((leaf) => typeof leaf.ro !== "string").map((leaf) => leaf.path)).toEqual([]);
  });

  it("writes ș and ț with the comma below, never the cedilla ş ţ", () => {
    expect(leaves.filter((leaf) => /[şţŞŢ]/.test(String(leaf.ro))).map((leaf) => `${leaf.path}: ${leaf.ro}`)).toEqual([]);
  });

  it("leaves no English sentence untranslated", () => {
    const english = leaves.filter(
      (leaf) => leaf.ro === leaf.en && /[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(leaf.en) && !SAME_IN_ROMANIAN.test(leaf.en) && !/^https?:|^\/|[<{]/.test(leaf.en),
    );
    expect(english.map((leaf) => `${leaf.path}: ${leaf.en}`)).toEqual([]);
  });

  it("keeps every {placeholder} of the English", () => {
    const holes = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");
    expect(leaves.filter((leaf) => holes(String(leaf.ro)) !== holes(leaf.en)).map((leaf) => `${leaf.path}: ${leaf.ro}`)).toEqual([]);
  });

  it("gives a count plural three forms (one|few|other) where English has two", () => {
    const plurals = leaves.filter((leaf) => leaf.en.split("|").length === 2 && leaf.en.split("|").every((form) => /\{\w+\}/.test(form)) && !/[<>]/.test(leaf.en));
    expect(plurals.filter((leaf) => String(leaf.ro).split("|").length !== 3).map((leaf) => `${leaf.path}: ${leaf.ro}`)).toEqual([]);
  });
});

describe("Romanian plurals", () => {
  it("picks one for 1, few for 0 and 2-19 (and 101-119), other with \"de\" from 20", () => {
    const template = "{count} articol|{count} articole|{count} de articole";
    expect([0, 1, 2, 19, 20, 21, 100, 101, 119, 120].map((count) => plural(template, count))).toEqual([
      "0 articole",
      "1 articol",
      "2 articole",
      "19 articole",
      "20 de articole",
      "21 de articole",
      "100 de articole",
      "101 articole",
      "119 articole",
      "120 de articole",
    ]);
  });

  it("leaves the two-form languages as they were", () => {
    expect([1, 2, 20].map((count) => plural("{count} article|{count} articles", count))).toEqual(["1 article", "2 articles", "20 articles"]);
    expect(pluralForm("{n} min read", 5)).toBe("{n} min read");
  });

  it("is used by the blog's own counts and the credit counts", () => {
    expect(fill(BLOG_CHROME.ro.articles, { n: 25 })).toBe("25 de articole");
    expect(fill(BLOG_CHROME.ro.articles, { n: 1 })).toBe("1 articol");
    expect(creditsIn(QUOTE_CREDITS_COPY.ro, 1000, "ro")).toBe("1.000 de credite");
    expect(creditsIn(QUOTE_CREDITS_COPY.ro, 5, "ro")).toBe("5 credite");
  });
});

describe("Romanian formats and addresses", () => {
  it("writes dates and numbers the Romanian way", () => {
    expect(formatDate("2026-12-02T12:00:00Z", "ro", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })).toBe("2 decembrie 2026");
    expect(blogDate("2026-12-02", "ro")).toBe("2 decembrie 2026");
    expect(formatNumber(1234.5, "ro")).toBe("1.234,5");
  });

  it("is a prefixed language with its own pages, hreflang and redirects", () => {
    expect(LOCALES).toContain("ro");
    expect(PREFIXED_LOCALES).toContain("ro");
    expect(LOCALE_NAMES.ro).toBe("Română");
    expect(localePath("ro", "/pricing")).toBe("/ro/pricing");
    expect(localePath("ro", "/privacy")).toBe("/privacy");
    expect(splitLocale("/ro/pricing")).toEqual({ locale: "ro", path: "/pricing" });
    expect(languageAlternates("/pricing").ro).toBe("/ro/pricing");
    expect(MOVED_PAGE_LOCALES).toContain("ro");
  });
});
