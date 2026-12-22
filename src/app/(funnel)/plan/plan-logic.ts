import { localePath, type Locale } from "@/lib/i18n/config";
import type { Plural } from "@/lib/i18n/dec22-plan-funnel";
import { format } from "@/lib/i18n/format";
import { campaignParams } from "@/lib/start-funnel/state";

/**
 * The 30-day plan funnel (client, 22 Dec 2026, design
 * RepGet-Website-Funnel.html): its screens and their addresses, the sample
 * calendar, the website check and the plan's sums, apart from the drawing
 * (plan-flow.tsx) so they can be tested.
 *
 * EVERY SCREEN HAS ITS OWN ADDRESS (/plan, /plan/business, ...), as on /start:
 * the page views counted per address (components/consent-banner.tsx) show
 * where visitors stop, and back and forward work.
 */

export const PLAN_PATH = "/plan";

/** The design's 11 screens in order: the calendar, 4 questions, the hours, the pace, the website, the case study, the plans, the plan. */
export const PLAN_STEPS = ["intro", "business", "goal", "blocker", "posting", "time", "pace", "website", "results", "plans", "your-plan"] as const;
export type PlanStep = (typeof PLAN_STEPS)[number];

export type PlanAnswers = {
  /** The four questions' choices, 0-3. */
  picks: (number | undefined)[];
  hours: number;
  domain: string;
};

export const EMPTY_ANSWERS: PlanAnswers = { picks: [], hours: 3, domain: "" };

/** The screen number (0 = the calendar) of an address's segments; null for one the funnel does not have. */
export function stepFromSegments(segments: string[] | undefined): number | null {
  if (!segments || segments.length === 0) return 0;
  if (segments.length > 1) return null;
  const index = PLAN_STEPS.indexOf(segments[0] as PlanStep);
  return index > 0 ? index : null;
}

/** The screen of the browser's address ("/fr/plan/goal"); the first for anything else. */
export function stepFromPathname(pathname: string): number {
  const parts = pathname.split("/").filter(Boolean);
  const at = parts.indexOf("plan");
  return (at === -1 ? 0 : stepFromSegments(parts.slice(at + 1))) ?? 0;
}

/** A screen's address, with the ad's campaign tags kept (as /start's). */
export function stepAddress(locale: Locale, step: number, search: string | URLSearchParams = ""): string {
  const base = localePath(locale, PLAN_PATH);
  const path = step <= 0 ? base : `${base}/${PLAN_STEPS[step]}`;
  const query = campaignParams(search).toString();
  return query ? `${path}?${query}` : path;
}

/** The first screen whose answers are still missing: a later screen opened on its own starts there. */
export function firstOpen(answers: PlanAnswers): number {
  for (let i = 0; i < 4; i++) if (answers.picks[i] === undefined) return i + 1;
  if (!answers.domain) return PLAN_STEPS.indexOf("website");
  return PLAN_STEPS.length - 1;
}

/** Whether a screen can be drawn with these answers (the questions before it, and the website after its screen). */
export function canShow(step: number, answers: PlanAnswers): boolean {
  if (step <= 0) return true;
  const open = firstOpen(answers);
  return step <= open;
}

/**
 * The website typed in (design submitSite): a bare name or an http(s)
 * address, no account details, port, spaces or path tricks. Returns its
 * host without www., or null.
 */
export function websiteHost(value: string): string | null {
  const typed = value.trim();
  if (!typed || /[\s@\\]/.test(typed.split(/[?#]/)[0]) || typed.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (url.username || url.password || url.port || host.length > 253) return null;
  return /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]+)$/.test(host) ? host : null;
}

/** A Plural's form for a number, in the language's rules ("few" where it has it, as Romanian). */
export function plural(forms: Plural, n: number, locale: Locale, values: Record<string, string | number> = {}): string {
  const rule = new Intl.PluralRules(locale).select(n);
  const template = rule === "one" ? forms.one : rule === "few" && forms.few ? forms.few : forms.other;
  return format(template, { n, ...values });
}

// ------------------------------------------------------------------ calendar

/** The design's 31 days: 0 an article, 1 a brand mention, 2-7 a social post (networks[i]), -1 a quiet day. */
export const SAMPLE_SCHEDULE = [0, 2, 3, 4, 0, 5, 6, 1, 0, 2, 7, -1, 3, 0, 4, 2, 1, 0, 6, 5, 3, 0, 2, 4, -1, 0, 7, 1, 2, 0, 3] as const;
/** The days the notice walks through, in the design's order. */
export const SAMPLE_TOUR = [1, 2, 8, 13, 14, 19, 24, 28, 30, 31, 6, 9, 16, 17, 21, 26, 29] as const;
/** The networks of the badges: 0 and 1 are RepGet's article and mention. */
export const SAMPLE_NETWORKS = ["Article", "Mention", "Instagram", "LinkedIn", "Facebook", "Pinterest", "YouTube", "X"] as const;

export type CalendarDay = { day: number; kind: number; design: string; label: string | null };

export type SampleCalendar = {
  /** "January 2027", in the language. */
  month: string;
  /** Empty cells before the 1st, the week starting on Monday. */
  lead: number;
  days: CalendarDay[];
  counts: { active: number; articles: number; posts: number; mentions: number };
  /** The days the notice walks through, those this month has. */
  tour: number[];
};

/**
 * The calendar of the NEXT month (the design showed a fixed January 2027):
 * the design's sample activity laid on its days, cut to its length. It is an
 * example, and the page says so.
 */
export function sampleCalendar(now: Date, locale: Locale, words: { now: string; tips: string }): SampleCalendar {
  const year = now.getUTCMonth() === 11 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  const month = (now.getUTCMonth() + 1) % 12;
  const first = new Date(Date.UTC(year, month, 1));
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  let poster = 0;
  const days: CalendarDay[] = [];
  for (let day = 1; day <= length; day++) {
    const kind = SAMPLE_SCHEDULE[day - 1] ?? -1;
    if (kind < 0) {
      days.push({ day, kind, design: "date", label: null });
      continue;
    }
    if (kind === 0) days.push({ day, kind, design: "paper", label: null });
    else if (kind === 1) days.push({ day, kind, design: "mention", label: "@" });
    else {
      const shade = poster++ % 7;
      days.push({ day, kind, design: `poster p${shade}`, label: shade === 1 ? words.now : shade === 4 ? words.tips : "" });
    }
  }
  const counts = {
    active: days.filter((d) => d.kind >= 0).length,
    articles: days.filter((d) => d.kind === 0).length,
    posts: days.filter((d) => d.kind >= 2).length,
    mentions: days.filter((d) => d.kind === 1).length,
  };
  const name = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return {
    month: name.charAt(0).toLocaleUpperCase(locale) + name.slice(1),
    lead,
    days,
    counts,
    tour: SAMPLE_TOUR.filter((day) => day <= length && (SAMPLE_SCHEDULE[day - 1] ?? -1) >= 0),
  };
}

/** Monday to Sunday, short, in the language. */
export function weekdayNames(locale: Locale): string[] {
  const names = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  // 5 January 2026 was a Monday.
  return Array.from({ length: 7 }, (_, i) => {
    const name = names.format(new Date(Date.UTC(2026, 0, 5 + i))).replace(/\.$/, "");
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  });
}

// ------------------------------------------------------------------ the plan

/**
 * Pieces a week (design render): half the hours, rounded up, plus one for
 * someone who already posts a few times a week, plus one for the social
 * goal, at most 6.
 */
export function weeklyPieces(answers: PlanAnswers): number {
  const [, goal, , cadence] = answers.picks;
  return Math.min(6, Math.ceil(answers.hours / 2) + Number((cadence ?? 0) >= 2) + Number(goal === 2));
}
