import { describe, expect, it } from "vitest";

import { ESSENTIAL, LIFECYCLE_COPY, LIFECYCLE_KINDS, renderLifecycleEmail, type LifecycleEmail, type LifecycleKind } from "@/lib/email/lifecycle-copy";
import { LOCALES } from "@/lib/i18n/config";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { EMAILS_COPY } from "@/lib/i18n/emails";
import { planHasVisibilityPerks } from "@/lib/plans/benefits";

/**
 * Every lifecycle email in all five languages: the same sentences, the same
 * {placeholders} as the English, nothing empty, and every one renders with
 * no placeholder left unfilled. A translation that dropped {date} would ship
 * a promise with no date in it.
 */

/** Every string in a copy object, by its path ("trial_started.card"). */
function strings(value: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") out.set(path, value);
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      for (const [p, s] of strings(child, path ? `${path}.${key}` : key)) out.set(p, s);
    }
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

const SAMPLES: Record<LifecycleKind, LifecycleEmail> = {
  welcome: { kind: "welcome", invited: false },
  setup_reminder: { kind: "setup_reminder" },
  confirm_reminder: { kind: "confirm_reminder", domain: "example.com", last: true },
  trial_started: { kind: "trial_started", websiteId: "w1", domain: "example.com", plan: "Growth", endsOn: new Date("2026-12-01T00:00:00Z"), provider: "stripe" },
  trial_progress: { kind: "trial_progress", websiteId: "w1", domain: "example.com", articlesWritten: 2, articlesLive: 1, topicsPlanned: 8 },
  trial_ending: { kind: "trial_ending", websiteId: "w1", domain: "example.com", plan: "Growth", endsOn: new Date("2026-12-01T00:00:00Z"), visibilityPerks: true },
  trial_ended: { kind: "trial_ended", websiteId: "w1", domain: "example.com" },
  plan_started: { kind: "plan_started", websiteId: "w1", domain: "example.com", plan: "Growth" },
  payment_failed: { kind: "payment_failed", websiteId: "w1", domain: "example.com", plan: "Growth" },
  cancellation_confirmed: {
    kind: "cancellation_confirmed",
    websiteId: "w1",
    domain: "example.com",
    plan: "Growth",
    endsOn: new Date("2026-12-01T00:00:00Z"),
    trial: false,
  },
  first_article_ready: { kind: "first_article_ready", websiteId: "w1", articleId: "a1", domain: "example.com", title: "Hello", publishing: false, connected: false },
  article_published: { kind: "article_published", websiteId: "w1", articleId: "a1", domain: "example.com", title: "Hello", url: "https://example.com/hello" },
  article_failed: { kind: "article_failed", websiteId: "w1", articleId: "a1", domain: "example.com", title: "Hello", error: "401 Unauthorized" },
  free_publish_hold: { kind: "free_publish_hold", websiteId: "w1", domain: "example.com", waiting: 2 },
  video_views: { kind: "video_views", websiteId: "w1", domain: "example.com", title: "Clip", views: 500 },
  referral_reward: { kind: "referral_reward", credits: 50 },
  weekly_summary: { kind: "weekly_summary", articlesPublished: 3, liveArticles: 12, socialPosts: 4, videosPosted: 2, credits: 120 },
  winback: { kind: "winback", websiteId: "w1", ended: "plan", percentOff: 20, credits: 100 },
  network_profile_live: { kind: "network_profile_live", name: "Acme", profilePath: "/@acme", hideUrl: "https://app.test/network/hide/token" },
  network_upvote: { kind: "network_upvote", name: "Acme", profilePath: "/@acme", count: 2, total: 5 },
  network_dofollow_offer: { kind: "network_dofollow_offer", name: "Acme", domain: "acme.com" },
  free_flow_ready: { kind: "free_flow_ready", websiteId: "w1", articleId: "a1", domain: "example.com", title: "Hello", step: 3 },
  free_flow_unlock: { kind: "free_flow_unlock", websiteId: "w1", domain: "example.com", title: "Hello", more: 26 },
  website_opportunity: {
    kind: "website_opportunity",
    websiteId: "w1",
    opportunityId: "o1",
    domain: "acme.com",
    headline: "Your visitors have nowhere to read about you",
    problem: "acme.com has no blog.",
    solution: "A blog section on the homepage.",
    proof: { type: "checks", checks: ["blog_link", "blog_articles"] },
    pictureUrl: "https://app.test/api/opportunities/image?id=o1&role=proof&token=t",
    pictureDevice: "mobile",
  },
  monthly_banner: { kind: "monthly_banner", websiteId: "w1", brandName: "Acme", month: "2027-01", pictureUrl: "https://app.test/api/monthly-banners/b1?size=wide&token=t" },
};

describe("lifecycle email copy", () => {
  const english = strings(LIFECYCLE_COPY.en);

  it.each(LOCALES)("%s has every sentence, with the English placeholders", (locale) => {
    const theirs = strings(LIFECYCLE_COPY[locale]);
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [path, text] of english) {
      expect(theirs.get(path)?.trim(), `${locale} ${path}`).toBeTruthy();
      expect(placeholders(theirs.get(path)!), `${locale} ${path}`).toEqual(placeholders(text));
    }
  });

  it("has a copy and a sample for every kind", () => {
    for (const kind of LIFECYCLE_KINDS) {
      expect(LIFECYCLE_COPY.en[kind]).toBeDefined();
      expect(SAMPLES[kind].kind).toBe(kind);
      expect(typeof ESSENTIAL[kind]).toBe("boolean");
    }
  });

  it.each(LOCALES)("renders every email in %s with nothing left unfilled", (locale) => {
    for (const kind of LIFECYCLE_KINDS) {
      const email = renderLifecycleEmail(SAMPLES[kind], {
        locale,
        name: "Ada",
        appUrl: "https://app.test",
        unsubscribeUrl: ESSENTIAL[kind] ? null : "https://app.test/unsubscribe/token",
      });
      for (const part of [email.subject, email.text, email.html]) expect(part, `${locale} ${kind}`).not.toMatch(/\{\w+\}/);
      expect(email.html).toContain(`lang="${locale}"`);
      // One button, to the app.
      expect(email.text).toContain("https://app.test/");
      // The unsubscribe link on tips and reports only.
      expect(email.text.includes("/unsubscribe/"), `${locale} ${kind}`).toBe(!ESSENTIAL[kind]);
    }
  });

  it("leaves out a weekly figure that is zero or unknown", () => {
    const email = renderLifecycleEmail(
      { kind: "weekly_summary", articlesPublished: 2 },
      { locale: "en", name: null, appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/t" },
    );
    expect(email.text).toContain("Articles published: 2");
    expect(email.text).not.toMatch(/Videos posted|Credit balance|Social posts/);
  });

  it("escapes what it is given", () => {
    const email = renderLifecycleEmail(
      { kind: "article_published", websiteId: "w1", articleId: "a1", domain: "example.com", title: "<script>x</script>", url: "https://example.com/a" },
      { locale: "en", name: "<b>Ada</b>", appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/t" },
    );
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<b>Ada</b>");
  });
});

describe("email settings copy", () => {
  const english = strings(EMAILS_COPY.en);
  it.each(LOCALES)("%s has every sentence", (locale) => {
    const theirs = strings(EMAILS_COPY[locale]);
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const path of english.keys()) expect(theirs.get(path)?.trim(), `${locale} ${path}`).toBeTruthy();
  });
});

describe("the Email Autopilot additions (2026-11-11)", () => {
  const context = { locale: "en" as const, name: null, appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/t" };

  it("day 2: the journey sentence, and only the figures there are", () => {
    const email = renderLifecycleEmail({ kind: "trial_progress", websiteId: "w1", domain: "example.com", articlesWritten: 2 }, context);
    expect(email.subject).toBe("Fingers crossed! example.com has started its journey with RepGet");
    expect(email.text).toContain("Fingers crossed! example.com has started its journey with RepGet. We will share its updates and stats with you here.");
    expect(email.text).toContain("Articles written: 2");
    expect(email.text).not.toMatch(/Articles live|Topics planned/);
    const empty = renderLifecycleEmail({ kind: "trial_progress", websiteId: "w1", domain: "example.com" }, context);
    expect(empty.text).toContain("RepGet is preparing the first articles now.");
    expect(empty.text).not.toContain("So far");
  });

  it("the free trial ending keeps every billing fact, beside the growth message", () => {
    for (const locale of LOCALES) {
      const email = renderLifecycleEmail(
        { kind: "trial_ending", websiteId: "w1", domain: "example.com", plan: "Grow", endsOn: new Date("2026-12-01T00:00:00Z"), visibilityPerks: true },
        { ...context, locale, unsubscribeUrl: null },
      );
      const c = LIFECYCLE_COPY[locale].trial_ending;
      for (const sentence of [c.cancel, c.blogPost, c.social, c.backlink]) expect(email.text, locale).toContain(sentence);
      expect(email.text, locale).toContain("example.com");
      expect(email.text, locale).toContain("Grow");
      expect(email.text, locale).toContain("2026");
    }
    const en = renderLifecycleEmail(
      { kind: "trial_ending", websiteId: "w1", domain: "example.com", plan: "Grow", endsOn: new Date("2026-12-01T00:00:00Z"), visibilityPerks: true },
      { ...context, unsubscribeUrl: null },
    );
    expect(en.text).toMatch(/The free trial for example.com ends on .*2026. Your Grow plan then starts and the first payment is taken./);
    expect(en.text).toContain("Continue growing with RepGet");
    expect(en.text).toContain("You can earn links from relevant websites in RepGet's partner network.");
    expect(ESSENTIAL.trial_ending).toBe(true);
  });

  it("the free trial ending tells only a plan with visibility perks of the blog post and the social mention, and claims no domain rating", () => {
    for (const locale of LOCALES) {
      const c = LIFECYCLE_COPY[locale].trial_ending;
      const ending = (plan: string, tier: string) =>
        renderLifecycleEmail(
          { kind: "trial_ending", websiteId: "w1", domain: "example.com", plan, endsOn: new Date("2026-12-01T00:00:00Z"), visibilityPerks: planHasVisibilityPerks(tier) },
          { ...context, locale, unsubscribeUrl: null },
        );
      const launch = ending("Launch", "launch");
      for (const sentence of [c.blogPost, c.social]) expect(launch.text, locale).not.toContain(sentence);
      for (const sentence of [c.body.split("{")[0], c.backlink, c.cancel]) expect(launch.text, locale).toContain(sentence);
      const grow = ending("Grow", "grow");
      for (const sentence of [c.blogPost, c.social]) expect(grow.text, locale).not.toContain(sentence);
      expect(grow.text, locale).toContain(c.backlink);
      for (const tier of ["scale", "grow_visibility"]) {
        const email = ending("Scale", tier);
        for (const sentence of [c.blogPost, c.social, c.backlink]) expect(email.text, `${locale} ${tier}`).toContain(sentence);
      }
      for (const email of [launch, grow, ending("Scale", "scale")]) {
        expect(email.text, locale).not.toMatch(/DR ?60|dofollow/i);
        expect(email.html, locale).not.toMatch(/DR ?60|dofollow/i);
      }
    }
  });

  it("the win-back says first payment, the figures given, and opens Billing", () => {
    const email = renderLifecycleEmail({ kind: "winback", websiteId: null, ended: "trial", percentOff: 20, credits: 100 }, context);
    expect(email.subject).toBe("Come back to RepGet: 100 extra credits and 20% off");
    expect(email.text).toContain("Your RepGet free period has ended.");
    expect(email.text).toContain("20% off your first payment when you restart a plan, monthly or yearly.");
    expect(email.text).toContain("100 extra credits, added as soon as that first payment goes through.");
    expect(email.text).toContain("https://app.test/billing");
    expect(ESSENTIAL.winback).toBe(false);
    expect(ESSENTIAL.trial_progress).toBe(false);
  });
});

describe("the website improvement email (15 Dec: one problem, its proof, one button)", () => {
  type Opportunity = Extract<LifecycleEmail, { kind: "website_opportunity" }>;
  const sample = SAMPLES.website_opportunity as Opportunity;
  const context = { locale: "en" as const, name: "Ada", appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/t" };
  const render = (overrides: Partial<Opportunity> = {}, locale: (typeof LOCALES)[number] = "en") => renderLifecycleEmail({ ...sample, ...overrides }, { ...context, locale });

  it("shows the measured time as two bars, and as sentences in the plain text", () => {
    const email = render({ proof: { type: "speed", seconds: 6.4, goodSeconds: 2.5 }, pictureUrl: null });
    expect(email.html).toContain("6.4 s");
    expect(email.html).toContain("2.5 s");
    expect(email.html).toContain('width="100%"><tr><td height="10"');
    expect(email.html).toContain('width="39%"><tr><td height="10"');
    expect(email.html).toContain("Measured with Google PageSpeed");
    expect(email.text).toContain("6.4 seconds");
    expect(email.text).toContain("Measured with Google PageSpeed");
    // The logo is the only picture left.
    expect(email.html.match(/<img /g)).toHaveLength(1);
  });

  it("lists at most five lines and says how many more there are", () => {
    const pages = Array.from({ length: 10 }, (_, index) => ({ path: `/old-${index}`, status: 404 }));
    const email = render({ proof: { type: "pages", pages, total: 14 } });
    expect(email.text).toContain("- /old-4 does not open (error 404)");
    expect(email.text).not.toContain("/old-5");
    expect(email.text).toContain("And 9 more");
    expect(render({ proof: { type: "pages", pages: pages.slice(0, 2), total: 2 } }).text).not.toContain("more, shown");
    // A sixth line is shown, not counted.
    const six = render({ proof: { type: "pages", pages: pages.slice(0, 6), total: 6 } }).text;
    expect(six).toContain("/old-5");
    expect(six).not.toContain("more, shown");
  });

  it("keeps a phone picture phone-sized and a computer's wide, and works with neither picture nor proof", () => {
    expect(render().html).toContain("max-width:240px");
    expect(render({ pictureDevice: "desktop" }).html).toContain("max-width:450px");
    const bare = render({ proof: null, pictureUrl: null });
    expect(bare.text).toContain("acme.com has no blog.");
    expect(bare.text).toContain("How we fix it\nA blog section on the homepage.");
  });

  it.each(LOCALES)("never speaks of a before and after, a score or an audit in %s", (locale) => {
    const email = render({}, locale);
    expect(email.text).not.toMatch(/before and after|before\/after|score|audit|antes y después|prima e dopo|avant.après|vorher/i);
    // One button, and its address written out once under it.
    expect(email.html.match(/improvements\?o=o1/g)).toHaveLength(4);
  });

  it("shows the picture, opens the improvement in the app, and escapes the AI's words", () => {
    const email = renderLifecycleEmail(
      { ...(SAMPLES.website_opportunity as Extract<LifecycleEmail, { kind: "website_opportunity" }>), headline: "<b>New</b> blog", problem: "Visitors <i>leave</i>.", proof: { type: "services", missing: ["<img src=x>"], have: [] } },
      { locale: "en", name: "Ada", appUrl: "https://app.test", unsubscribeUrl: "https://app.test/unsubscribe/t" },
    );
    expect(email.subject).toContain("New");
    expect(email.html).toContain('src="https://app.test/api/opportunities/image?id=o1&amp;role=proof&amp;token=t"');
    expect(email.html).toContain('alt="A picture of acme.com, as our check saw it"');
    expect(email.html).not.toContain("<img src=x>");
    expect(email.text).toContain("https://app.test/websites/w1/improvements?o=o1");
    expect(email.html).not.toContain("<b>New</b>");
    expect(email.html).not.toContain("<i>leave</i>");
    expect(ESSENTIAL.website_opportunity).toBe(false);
  });
});

describe("the Free 3-article flow's last article (16 Dec 2026)", () => {
  const context = { name: null, appUrl: "https://app.test", unsubscribeUrl: null };
  const email = (locale: (typeof LOCALES)[number], step: 0 | 1 | 3 | 7, last: boolean) =>
    renderLifecycleEmail({ kind: "free_flow_ready", websiteId: "w1", articleId: "a1", domain: "example.com", title: "Hello", step, last }, { ...context, locale });

  it.each(LOCALES)("%s: says a plan continues, and promises no other free article", (locale) => {
    const c = LIFECYCLE_COPY[locale].free_flow_ready;
    for (const step of [0, 1, 3, 7] as const) {
      const text = email(locale, step, true).text;
      expect(text).toContain(DEC16_FREE_FLOW[locale].email.next);
      expect(text).not.toContain(c.next);
      expect(text).not.toContain(c.how);
      expect(`${email(locale, step, true).subject} ${text}`).not.toMatch(/\{\w+\}/);
      // The first and the second article keep their sentences.
      expect(email(locale, step, false).text).toContain(c.next);
    }
    expect(email(locale, 3, true).subject).toBe(DEC16_FREE_FLOW[locale].email.subject3.replace("{domain}", "example.com"));
    expect(email(locale, 7, true).subject).toBe(DEC16_FREE_FLOW[locale].email.subject7.replace("{domain}", "example.com"));
  });
});
