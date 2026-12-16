import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LOCALES } from "@/lib/i18n/config";
import { STEP3_COPY } from "@/lib/i18n/improvement-checks/step3";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";

import { buildPitchPrompt, heldFinding, type PitchInput } from "../../ai";
import { opportunitySignature } from "../../signature";
import type { Finding } from "../../detect/rules";
import { proofOf, proofText } from "../../proof";
import { canJudgeDeep, deepFindings } from "../rules";
import type { FactRow } from "../types";
import { at, keyAt, page, PAGES, pair, site, trend, turn } from "./fixtures";
import { STEP3_KINDS } from "./kinds";
import { almostFirstPageRule, competingPagesRule, losingVisitorsRule, notClickedRule, STEP3_NOTES, unansweredSearchesRule } from "./rules";
import { isNameSearch, sameSearch, Vocabulary, within } from "./words";

const rowsOf = (finding: Finding | null) => (finding?.evidence.rows ?? []) as FactRow[];

describe("a healthy website, or one without Search Console", () => {
  it("gives nothing", () => {
    expect(deepFindings(site(null))).toEqual([]);
    expect(deepFindings(site({ pairs: [], turns: [], trends: [] }))).toEqual([]);
    const pairs = [pair("wedding video milan", "/wedding-video", { clicks: 60 }), pair("corporate video production", "/corporate-video", { clicks: 25, position: 7 }), pair("northlight films", "/", { position: 1, clicks: 500 })];
    const trends = [trend("/wedding-video", [30, 31, 29, 30, 31, 28, 30, 33], { listed: false })];
    expect(deepFindings(site({ pairs, turns: [], trends }))).toEqual([]);
  });
});

describe("search_not_clicked", () => {
  const rare = pair("wedding video milan", "/wedding-video", { impressions: 1200, clicks: 5, position: 3.6 });
  const run = (...pairs: ReturnType<typeof pair>[]) => notClickedRule(site({ pairs }));

  it("shows the page as Google does, with its own numbers", () => {
    const finding = run(rare);
    expect(finding).toMatchObject({ kind: "search_not_clicked", pageUrl: at("/"), evidence: { style: "google", confirm: false, total: 1 } });
    expect(rowsOf(finding)).toEqual([{ text: "Wedding video in Milan", url: at("/wedding-video"), detail: "Wedding video in Milan, told with care.", note: "shown_not_clicked", values: { search: "wedding video milan", place: 4, impressions: 1200, count: 5, days: 28 } }]);
  });
  it("is quiet with a usual number of clicks, too few impressions, or another page getting the clicks", () => {
    expect(run({ ...rare, clicks: 20, searchClicks: 20 })).toBeNull();
    expect(run({ ...rare, impressions: 250, clicks: 1, searchClicks: 1 })).toBeNull();
    expect(run({ ...rare, searchClicks: 70 })).toBeNull();
  });
  it("is quiet off the first page, at place 1 (Google's AI answers count there) and on single days", () => {
    expect(run({ ...rare, position: 12, firstPage: 0.2 })).toBeNull();
    expect(run({ ...rare, position: 9, firstPage: 0.5 })).toBeNull();
    expect(run({ ...rare, position: 1.1 })).toBeNull();
    expect(run({ ...rare, days: 4 })).toBeNull();
  });
  it("leaves out names, subjects the page is not about, and articles", () => {
    expect(run({ ...rare, search: "northlight films wedding video" })).toBeNull();
    expect(run({ ...rare, search: "rossi wedding video" })).toBeNull();
    expect(run({ ...rare, search: "brightday studio wedding video" })).toBeNull();
    expect(run({ ...rare, search: "milan" })).toBeNull();
    expect(notClickedRule(site({ pairs: [rare], posts: [{ key: keyAt("/wedding-video"), title: "Wedding video" }] }))).toBeNull();
    expect(notClickedRule(site({ pairs: [rare] }, { pages: PAGES.map((item) => (item.path === "/wedding-video" ? { ...item, noindex: true } : item)) }))).toBeNull();
  });
  it("adds up a page's searches when no single one says enough, the good ones included", () => {
    const small = ["wedding video milan", "wedding video como", "wedding video rome", "milan wedding"].map((search) => pair(search, "/wedding-video", { impressions: 200, clicks: 1, position: 4 }));
    expect(rowsOf(run(...small))[0]).toMatchObject({ note: "shown_not_clicked_many", values: { searches: 4, impressions: 800, count: 4 } });
    expect(run(...small, pair("wedding video", "/wedding-video", { impressions: 200, clicks: 12 }))).toBeNull();
  });
});

describe("almost_first_page", () => {
  const near = [pair("wedding video milan", "/wedding-video", { impressions: 140, clicks: 1, position: 12.4, firstPage: 0.1 }), pair("corporate video milan", "/corporate-video", { impressions: 90, clicks: 0, position: 16, firstPage: 0 })];
  const run = (pairs: ReturnType<typeof pair>[]) => almostFirstPageRule(site({ pairs }));
  it("lists the searches, the most shown first", () => {
    expect(rowsOf(run(near))).toMatchObject([
      { text: "wedding video milan", detail: "Wedding video in Milan (/wedding-video)", note: "place_and_shown", values: { place: 12, impressions: 140, days: 28 } },
      { text: "corporate video milan" },
    ]);
  });
  it("is quiet for one small search, on the first page, far down, or when another page is on the first page", () => {
    expect(run([near[0]])).toBeNull();
    expect(run([{ ...near[0], impressions: 260 }])).not.toBeNull();
    expect(run(near.map((item) => ({ ...item, position: 9.8 })))).toBeNull();
    expect(run(near.map((item) => ({ ...item, position: 24 })))).toBeNull();
    expect(run(near.map((item) => ({ ...item, firstPage: 0.6 })))).toBeNull();
    expect(run([...near, pair("wedding video milan", "/", { impressions: 60, position: 7 })])).toBeNull();
  });
  it("counts the same search in another order once, and leaves out names and utility pages", () => {
    expect(run([near[0], { ...near[0], search: "milan wedding videos", impressions: 100 }])).toBeNull();
    expect(run(near.map((item) => ({ ...item, search: `${item.search} northlight` })))).toBeNull();
    expect(run(near.map((item) => ({ ...item, search: `video contact ${item.search}`, key: keyAt("/contact") })))).toBeNull();
  });
});

describe("losing_visitors", () => {
  const steady = trend("/corporate-video", [20, 22, 21, 20, 21, 20, 22, 20], { listed: false });
  const lost = trend("/wedding-video", [25, 26, 24, 25, 14, 11, 12, 10]);
  const run = (...trends: ReturnType<typeof trend>[]) => losingVisitorsRule(site({ trends }));
  it("finds the page that fell and stayed down, about that page", () => {
    const finding = run(lost, steady);
    expect(finding).toMatchObject({ pageUrl: at("/wedding-video"), evidence: { confirm: false } });
    expect(rowsOf(finding)).toEqual([{ text: "/wedding-video", mono: true, detail: "Wedding video in Milan", note: "clicks_fell", values: { before: 100, after: 47, days: 28 } }]);
  });
  it("also when the page is shown as often, in the same place, and opened less", () => {
    expect(run({ ...lost, positionAfter: 5, impressionsAfter: 2000 }, steady)).not.toBeNull();
  });
  it.each([
    ["few clicks", { weeks: [4, 5, 4, 5, 1, 2, 1, 1] }],
    ["a small fall", { weeks: [25, 26, 24, 25, 20, 19, 21, 18] }],
    ["a dip that recovered", { weeks: [25, 26, 24, 25, 6, 8, 10, 26] }],
    ["one busy week before", { weeks: [10, 11, 60, 10, 10, 11, 9, 10] }],
    ["fewer people searching: same place, shown less", { positionAfter: 5, impressionsAfter: 900 }],
    ["not under Losing Traffic", { listed: false }],
    ["the same fall a year ago", { yearAgo: { before: 80, after: 40 } }],
  ])("is quiet for %s", (_, change) => {
    expect(run({ ...lost, positionAfter: 7, ...change }, steady)).toBeNull();
  });
  it("is quiet when the whole website fell alike, or another page took over", () => {
    expect(run({ ...lost, positionAfter: 7 }, { ...steady, weeks: [20, 22, 21, 20, 10, 9, 11, 10] })).toBeNull();
    expect(run(lost, steady, trend("/wedding-films", [1, 1, 1, 1, 10, 12, 11, 12], { listed: false }))).toBeNull();
  });
  it("is not fooled by chance: steady pages of every size, with the luck of ordinary weeks", () => {
    // A fixed random series, so the test gives the same answer every time.
    let seed = 20261215;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const clicks = (mean: number) => {
      const days = 200;
      return Array.from({ length: days }, random).filter((value) => value < mean / days).length;
    };
    let found = 0;
    const tries = 4000;
    for (let i = 0; i < tries; i += 1) {
      const mean = [8, 12, 25, 60][i % 4];
      const weeks = Array.from({ length: 8 }, () => clicks(mean));
      // The place moves by more than one: the worst case, as if it alone had slipped.
      if (losingVisitorsRule(site({ trends: [trend("/wedding-video", weeks, { positionAfter: 6.5 })] }))) found += 1;
    }
    expect(found / tries).toBeLessThan(0.002);
  });
  it("leaves articles to Losing Traffic, and says nothing without a full comparison", () => {
    expect(losingVisitorsRule(site({ trends: [lost, steady], posts: [{ key: lost.key, title: "x" }] }))).toBeNull();
    expect(losingVisitorsRule(site({}))).toBeNull();
  });
});

describe("competing_pages", () => {
  const search = "wedding video milan";
  const pairs = [pair(search, "/wedding-video", { impressions: 160, position: 13, days: 20, firstPage: 0.1 }), pair(search, "/wedding-films", { impressions: 120, position: 15, days: 18, firstPage: 0.1 })];
  const turns = [turn(search, "/wedding-video", 14), turn(search, "/wedding-films", 11)];
  const run = (changes: { pairs?: typeof pairs; turns?: typeof turns; pages?: typeof PAGES } = {}) => competingPagesRule(site({ pairs: changes.pairs ?? pairs, turns: changes.turns ?? turns }, { pages: changes.pages }));
  it("finds two pages that take turns, to be confirmed by meaning", () => {
    const finding = run({ pages: PAGES.map((item) => (item.path === "/wedding-films" ? { ...item, h2: ["Video"] } : item)) });
    expect(finding?.evidence.confirm).toBe(true);
    expect(rowsOf(finding)).toEqual([{ text: search, detail: "Wedding video in Milan / Wedding films", note: "pages_take_turns", values: { first: "/wedding-video", firstDays: 14, firstPlace: 13, second: "/wedding-films", secondDays: 11, secondPlace: 15 } }]);
  });
  const pages = PAGES.map((item) => (item.path === "/wedding-films" ? { ...item, h2: ["Video"] } : item));
  it("is quiet when one page leads, replaced the other for good, or both are up at once", () => {
    expect(run({ pages, turns: [turn(search, "/wedding-video", 24), turn(search, "/wedding-films", 3)] })).toBeNull();
    expect(run({ pages, turns: turns.map((item) => ({ ...item, takeovers: 1 })) })).toBeNull();
    expect(run({ pages, turns: turns.map((item) => ({ ...item, both: 8 })) })).toBeNull();
    expect(run({ pages, pairs: pairs.map((item) => ({ ...item, position: 3 })) })).toBeNull();
  });
  it("is quiet for two languages of one page, and for an article", () => {
    const versions = (change: object) => pages.map((item) => (item.path === "/wedding-films" ? { ...item, ...change } : item));
    expect(run({ pages: versions({ lang: "it" }) })).toBeNull();
    expect(run({ pages: versions({ versions: [{ lang: "en", url: at("/wedding-video"), key: keyAt("/wedding-video") }] }) })).toBeNull();
    expect(competingPagesRule(site({ pairs, turns, posts: [{ key: keyAt("/wedding-films"), title: "x" }] }, { pages }))).toBeNull();
  });
});

describe("unanswered_searches", () => {
  const asked = pair("video livestream milan", "/", { impressions: 300, clicks: 0, position: 34, firstPage: 0 });
  const run = (item = asked, options: Parameters<typeof site>[1] = {}, posts: { key: string; title: string }[] = []) => unansweredSearchesRule(site({ pairs: [item], posts }, options));
  it("finds a search whose subject is nowhere on the website, to be confirmed by meaning", () => {
    const finding = run();
    expect(finding?.evidence.confirm).toBe(true);
    expect(rowsOf(finding)).toEqual([{ text: "video livestream milan", note: "shown_without_page", values: { impressions: 300, days: 28, page: "/", place: 34 } }]);
  });
  it("is quiet when any page, address, article or part of a page has the word, in any form", () => {
    expect(run(asked, { pages: [...PAGES, page("/events", "Live streaming")] })).not.toBeNull();
    expect(run(asked, { pages: [...PAGES, page("/events", "Livestreams for events")] })).toBeNull();
    expect(run(asked, { pages: [...PAGES, page("/it/eventi", "Eventi", { lang: "it", text: "Facciamo anche livestreaming." })] })).toBeNull();
    expect(run(asked, {}, [{ key: keyAt("/blog/x"), title: "What a livestream costs" }])).toBeNull();
    const known = site({ pairs: [asked] });
    known.coverage.knownUrls = [at("/services/livestream")];
    expect(unansweredSearchesRule(known)).toBeNull();
  });
  it("is quiet for misspellings, names, on the first page, with little demand or pages unread", () => {
    expect(run({ ...asked, search: "weding video milan" })).toBeNull();
    expect(run({ ...asked, search: "corporat video prodution" })).toBeNull();
    expect(run({ ...asked, search: "north light video milan" })).toBeNull();
    expect(run({ ...asked, position: 9 })).toBeNull();
    expect(run({ ...asked, impressions: 60 })).toBeNull();
    expect(run({ ...asked, key: keyAt("/never-read") })).toBeNull();
    expect(run(asked, { complete: false })).toBeNull();
  });
  it("is quiet when only the town is missing, listed or not", () => {
    for (const search of ["wedding video london", "corporate video production manchester", "video in bergamo", "wedding video lecco", "london", "video studio london"]) expect(run({ ...asked, search }), search).toBeNull();
    expect(run({ ...asked, search: "livestream video london" })).not.toBeNull();
  });
  it("is quiet for a search in another alphabet or without any tie to the business", () => {
    expect(run({ ...asked, search: "видео съемка" })).toBeNull();
    expect(run({ ...asked, search: "pasta recipe" })).toBeNull();
  });
  it("lets the AI step see the website's pages and drops what it does not confirm", () => {
    const finding = run()!;
    const input = { locale: "en", website: { url: at("/"), name: null, industry: null, language: null, country: null, description: null }, brand: { primary: "#000000", accent: "#000000" }, findings: [finding], pages: [{ path: "/live-events", title: "Live events" }], allowedKinds: [], screenshots: { desktop: null, mobile: null } } as unknown as PitchInput;
    const prompt = buildPitchPrompt(input);
    expect(prompt).toContain("CHECK unanswered_searches");
    expect(prompt).toContain("/live-events | Live events");
    expect(heldFinding(finding, { unanswered_searches: [] })).toBeNull();
    expect(heldFinding(finding, { unanswered_searches: [1] })).not.toBeNull();
  });
});

describe("the same problem again", () => {
  it("keeps its signature when the list grows or changes order", () => {
    const signature = (finding: Finding | null) => opportunitySignature(finding!.kind, finding!.pageUrl, finding!.evidenceKey);
    const one = pair("wedding video milan", "/wedding-video", { impressions: 1200, clicks: 5 });
    const two = pair("corporate video milan", "/corporate-video", { impressions: 2400, clicks: 5 });
    expect(signature(notClickedRule(site({ pairs: [one] })))).toBe(signature(notClickedRule(site({ pairs: [two, one] }))));
  });
  it("is never called gone by a quiet rule", () => {
    for (const kind of STEP3_KINDS) expect(canJudgeDeep(kind, site({ pairs: [], turns: [], trends: [] }))).toBe(false);
  });
});

describe("the words", () => {
  const marks = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
  const NOTES = ["clicks_fell", "shown_not_clicked", "shown_not_clicked_many", "place_and_shown", "shown_without_page", "pages_take_turns"];
  it.each(LOCALES)("%s has every kind and note, with the same values in every form", (locale) => {
    const copy = STEP3_COPY[locale];
    expect(Object.keys(copy.kinds).sort()).toEqual([...STEP3_KINDS].sort());
    expect(Object.keys(copy.titles).sort()).toEqual([...STEP3_KINDS].sort());
    expect(Object.keys(copy.notes).sort()).toEqual([...NOTES].sort());
    for (const key of NOTES) {
      const wanted = marks(STEP3_COPY.en.notes[key].split("|").at(-1)!);
      const forms = copy.notes[key].split("|");
      if (forms.length > 1) expect(forms).toHaveLength(locale === "ro" ? 3 : 2);
      expect(marks(forms.at(-1)!), `${locale} ${key}`).toEqual(wanted);
      for (const form of forms) expect(wanted).toEqual(expect.arrayContaining(marks(form)));
    }
    expect(JSON.stringify(copy)).not.toMatch(/[—ŞşŢţ]/);
  });
  it.each(LOCALES)("%s fills every value of every rule's rows", (locale) => {
    const films = PAGES.map((item) => (item.path === "/wedding-films" ? { ...item, h2: ["Video"] } : item));
    const search = "wedding video milan";
    const all = [
      notClickedRule(site({ pairs: [pair(search, "/wedding-video", { impressions: 1200, clicks: 1 })] })),
      notClickedRule(site({ pairs: ["wedding video milan", "wedding video como", "wedding video rome", "milan wedding"].map((text) => pair(text, "/wedding-video", { impressions: 200, clicks: 0 })) })),
      almostFirstPageRule(site({ pairs: [pair(search, "/wedding-video", { impressions: 300, position: 12, firstPage: 0 })] })),
      losingVisitorsRule(site({ trends: [trend("/wedding-video", [25, 26, 24, 25, 14, 11, 12, 10])] })),
      competingPagesRule(site({ pairs: [pair(search, "/wedding-video", { position: 13 }), pair(search, "/wedding-films", { position: 15 })], turns: [turn(search, "/wedding-video", 14), turn(search, "/wedding-films", 11)] }, { pages: films })),
      unansweredSearchesRule(site({ pairs: [pair("video livestream milan", "/", { impressions: 300, position: 34 })] })),
    ];
    for (const finding of all) {
      expect(finding).not.toBeNull();
      const lines = proofText(proofOf(finding!.kind, finding!.evidence)!, improvementProofCopy(locale), locale);
      expect(lines[0]).toMatch(/\d/);
      expect(lines.join()).not.toMatch(/[{}|]|undefined/);
    }
  });
  it("gives the AI step a check for every kind that needs one", () => {
    for (const kind of STEP3_KINDS) expect(STEP3_NOTES[kind]?.write).toBeTruthy();
    expect(STEP3_NOTES.unanswered_searches?.check).toBeTruthy();
    expect(STEP3_NOTES.competing_pages?.check).toBeTruthy();
  });
});

describe("comparing words", () => {
  it("knows a name in all its forms, and no ordinary search", () => {
    const names = ["Northlight Films"];
    for (const search of ["northlight films", "northlightfilms.example", "nortlight films milan", "films northlight", "north light films"]) expect(isNameSearch(search, names), search).toBe(true);
    for (const search of ["wedding films milan", "night light", "corporate video"]) expect(isNameSearch(search, names), search).toBe(false);
  });
  it("finds a word in its other forms, short ones only whole", () => {
    const words = new Vocabulary(["Fotografo di matrimoni", "Hochzeitsvideos", "Space design"]);
    expect(words.knows("fotografi")).toBe(true);
    expect(words.knows("spa")).toBe(false);
    expect(words.knows("hochzeitsvideograf")).toBe(false);
    expect(words.mayKnow("hochzeitsvideograf")).toBe(true);
    expect(words.mayKnow("matrimonoi")).toBe(true);
    expect(words.mayKnow("drohne")).toBe(false);
    expect(within("abc", "abd", 1)).toBe(true);
    expect(sameSearch("videos milan wedding")).toBe(sameSearch("wedding video in milan"));
  });
});
