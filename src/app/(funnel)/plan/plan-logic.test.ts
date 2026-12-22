import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { PLAN_FUNNEL_COPY } from "@/lib/i18n/dec22-plan-funnel";

import { canShow, EMPTY_ANSWERS, firstOpen, plural, sampleCalendar, stepAddress, stepFromPathname, stepFromSegments, websiteHost, weekdayNames, weeklyPieces } from "./plan-logic";

/** The 30-day plan funnel's rules (design RepGet-Website-Funnel.html, 22 Dec 2026). */

const words = { now: "NOW", tips: "5 tips" };

describe("addresses", () => {
  it("names each screen and keeps only the campaign tags", () => {
    expect(stepAddress("en", 0)).toBe("/plan");
    expect(stepAddress("es", 1, "utm_source=meta&email=x@y.test")).toBe("/es/plan/business?utm_source=meta");
    expect(stepAddress("de", 10)).toBe("/de/plan/your-plan");
    expect(stepFromSegments(undefined)).toBe(0);
    expect(stepFromSegments(["goal"])).toBe(2);
    expect(stepFromSegments(["intro"])).toBeNull();
    expect(stepFromSegments(["nope"])).toBeNull();
    expect(stepFromSegments(["goal", "x"])).toBeNull();
    expect(stepFromPathname("/fr/plan/website")).toBe(7);
    expect(stepFromPathname("/plan")).toBe(0);
  });

  it("sends a later screen opened on its own to the first open question", () => {
    expect(canShow(3, EMPTY_ANSWERS)).toBe(false);
    expect(firstOpen(EMPTY_ANSWERS)).toBe(1);
    const asked = { ...EMPTY_ANSWERS, picks: [0, 1, 2, 3] };
    expect(canShow(6, asked)).toBe(true);
    expect(canShow(8, asked)).toBe(false);
    expect(firstOpen(asked)).toBe(7);
    expect(canShow(10, { ...asked, domain: "example.com" })).toBe(true);
  });
});

describe("websiteHost", () => {
  it("takes a name or an address and refuses the rest", () => {
    expect(websiteHost("www.Example.com")).toBe("example.com");
    expect(websiteHost("https://shop.example.co.uk/path?q=1")).toBe("shop.example.co.uk");
    expect(websiteHost("example")).toBeNull();
    expect(websiteHost("me@example.com")).toBeNull();
    expect(websiteHost("https://user:pw@example.com")).toBeNull();
    expect(websiteHost("example.com:8080")).toBeNull();
    expect(websiteHost("/example.com")).toBeNull();
    expect(websiteHost("exa mple.com")).toBeNull();
    expect(websiteHost("")).toBeNull();
  });
});

describe("sampleCalendar", () => {
  it("shows the next month, not a fixed one, with the design's sample laid on its days", () => {
    const january = sampleCalendar(new Date("2026-12-22T10:00:00Z"), "en", words);
    expect(january.month).toBe("January 2027");
    // 1 January 2027 is a Friday: four empty cells from Monday.
    expect(january.lead).toBe(4);
    expect(january.days).toHaveLength(31);
    expect(january.counts).toEqual({ active: 29, articles: 8, posts: 18, mentions: 3 });

    const february = sampleCalendar(new Date("2027-01-05T10:00:00Z"), "en", words);
    expect(february.month).toBe("February 2027");
    expect(february.days).toHaveLength(28);
    expect(february.lead).toBe(0);
    expect(february.tour.every((day) => day <= 28)).toBe(true);
    expect(february.counts.active).toBe(february.days.filter((d) => d.kind >= 0).length);
  });

  it("writes the month and weekdays in the language", () => {
    expect(sampleCalendar(new Date("2026-12-22T10:00:00Z"), "es", words).month.toLowerCase()).toContain("enero");
    expect(weekdayNames("en")).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(weekdayNames("de")).toHaveLength(7);
  });
});

describe("the plan's sums", () => {
  it("is half the hours rounded up, plus one for frequent posters and one for the social goal, at most 6", () => {
    expect(weeklyPieces({ picks: [0, 0, 0, 0], hours: 3, domain: "" })).toBe(2);
    expect(weeklyPieces({ picks: [0, 2, 0, 2], hours: 3, domain: "" })).toBe(4);
    expect(weeklyPieces({ picks: [0, 2, 0, 3], hours: 10, domain: "" })).toBe(6);
    expect(weeklyPieces({ picks: [0, 0, 0, 0], hours: 1, domain: "" })).toBe(1);
  });

  it("picks the language's plural form, Romanian's 'de' from 20", () => {
    const ro = PLAN_FUNNEL_COPY.ro.plan.pieces;
    expect(plural(ro, 1, "ro")).toBe("1 material");
    expect(plural(ro, 4, "ro")).toBe("4 materiale");
    expect(plural(ro, 24, "ro")).toBe("24 de materiale");
    expect(plural(PLAN_FUNNEL_COPY.en.plan.pieces, 1, "en")).toBe("1 piece");
  });
});

describe("the words", () => {
  it.each(LOCALES)("has every text in %s, the placeholders of English", (locale) => {
    const placeholders = (value: unknown): string[] =>
      typeof value === "string" ? (value.match(/\{\w+\}/g) ?? []).sort() : value && typeof value === "object" ? Object.entries(value).flatMap(([key, v]) => (key === "few" || key === "one" ? [] : placeholders(v).map((p) => `${key}:${p}`))) : [];
    const walk = (en: unknown, other: unknown, at: string) => {
      if (typeof en === "string") {
        expect(typeof other, at).toBe("string");
        // "titleEnd" is empty where the language puts the whole title before the highlight.
        if (en && !at.endsWith(".titleEnd")) expect((other as string).length, at).toBeGreaterThan(0);
        return;
      }
      for (const key of Object.keys(en as object)) walk((en as Record<string, unknown>)[key], (other as Record<string, unknown>)[key], `${at}.${key}`);
    };
    walk(PLAN_FUNNEL_COPY.en, PLAN_FUNNEL_COPY[locale], locale);
    expect(placeholders(PLAN_FUNNEL_COPY[locale])).toEqual(placeholders(PLAN_FUNNEL_COPY.en));
  });
});
