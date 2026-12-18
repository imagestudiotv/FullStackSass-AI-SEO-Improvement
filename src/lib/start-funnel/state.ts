import { localePath, type Locale } from "@/lib/i18n/config";
import { META_PARAMS } from "@/lib/meta-pixel";

/**
 * The start funnel (/start, for ads): its questions, the order of its
 * screens, where each one lives and what is carried to sign-up.
 *
 * EVERY SCREEN HAS ITS OWN ADDRESS (/start, /start/goal, ...). That is what
 * makes the browser's back button work, and what reports each step: the
 * existing page-view tracking (components/consent-banner.tsx, Vercel
 * Analytics) counts a page whenever the path changes, under the visitor's
 * cookie answer, with nothing added here.
 *
 * THE ANSWERS ARE NEVER IN THE ADDRESS. A query parameter that is not a
 * campaign tag would stop the Meta Pixel from reporting the page
 * (metaSafeAddress), and answers are nobody else's business. They stay in
 * this browser tab (lib/start-funnel/store.ts). Campaign tags are carried
 * from screen to screen and on to sign-up.
 *
 * Only the website address is stored with RepGet, through the normal
 * onboarding; there is no field for the rest, which only chooses the words
 * of the last screen.
 */

export const START_PATH = "/start";

export const START_GOALS = ["google", "ai", "content", "unsure"] as const;
export const START_WRITERS = ["nobody", "me", "team"] as const;
export const START_REACH = ["local", "country", "world"] as const;
export type StartGoal = (typeof START_GOALS)[number];
export type StartWriter = (typeof START_WRITERS)[number];
export type StartReach = (typeof START_REACH)[number];

export type StartAnswers = {
  hasWebsite?: "yes" | "no";
  goal?: StartGoal;
  writer?: StartWriter;
  reach?: StartReach;
  /** As typed, once it passed the address check (cleanWebsite). */
  domain?: string;
};

export const START_STEPS = ["site", "goal", "writer", "reach", "result", "website", "plan"] as const;
export type StartStep = (typeof START_STEPS)[number];

/** Nobody is asked who writes for a website that does not exist; without one, the website screen is the last. */
const WITHOUT_WEBSITE: readonly StartStep[] = ["site", "goal", "reach", "result", "website"];

export function stepsFor(answers: StartAnswers): readonly StartStep[] {
  return answers.hasWebsite === "no" ? WITHOUT_WEBSITE : START_STEPS;
}

function answered(step: StartStep, answers: StartAnswers): boolean {
  switch (step) {
    case "site":
      return answers.hasWebsite !== undefined;
    case "goal":
      return answers.goal !== undefined;
    case "writer":
      return answers.writer !== undefined;
    case "reach":
      return answers.reach !== undefined;
    case "result":
      return true;
    case "website":
      return answers.domain !== undefined;
    case "plan":
      return false;
  }
}

/** The first screen still waiting for an answer: as far as these answers reach. */
export function firstOpen(answers: StartAnswers): StartStep {
  const steps = stepsFor(answers);
  return steps.find((step) => !answered(step, answers)) ?? steps[steps.length - 1];
}

/** Whether this screen can be shown, or an earlier question is still open (a later screen's link opened on its own). */
export function canShow(step: StartStep, answers: StartAnswers): boolean {
  const steps = stepsFor(answers);
  const at = steps.indexOf(step);
  return at !== -1 && at <= steps.indexOf(firstOpen(answers));
}

export function nextStep(step: StartStep, answers: StartAnswers): StartStep | null {
  const steps = stepsFor(answers);
  return steps[steps.indexOf(step) + 1] ?? null;
}

export function previousStep(step: StartStep, answers: StartAnswers): StartStep | null {
  const steps = stepsFor(answers);
  return steps[steps.indexOf(step) - 1] ?? null;
}

function oneOf<T extends string>(options: readonly T[], value: unknown): T | undefined {
  return options.find((option) => option === value);
}

/** The answers as kept in the browser; anything unknown or damaged is dropped. */
export function parseAnswers(raw: string | null): StartAnswers {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    const stored = value as Record<string, unknown>;
    const answers: StartAnswers = {
      hasWebsite: oneOf(["yes", "no"] as const, stored.hasWebsite),
      goal: oneOf(START_GOALS, stored.goal),
      writer: oneOf(START_WRITERS, stored.writer),
      reach: oneOf(START_REACH, stored.reach),
      domain: typeof stored.domain === "string" && stored.domain && stored.domain.length <= 253 ? stored.domain : undefined,
    };
    for (const key of Object.keys(answers) as (keyof StartAnswers)[]) if (answers[key] === undefined) delete answers[key];
    return answers;
  } catch {
    return {};
  }
}

/** The screen a path names, or null when it names none. */
export function stepFromSegments(segments: readonly string[] | undefined): StartStep | null {
  if (!segments || segments.length === 0) return "site";
  // The first screen is /start itself; /start/site would be a second address for it.
  if (segments.length !== 1 || segments[0] === "site") return null;
  return oneOf(START_STEPS, segments[0]) ?? null;
}

/** The screen of the address in the browser ("/fr/start/goal"); the first one for anything else. */
export function stepFromPathname(pathname: string): StartStep {
  const segments = pathname.split("/").filter(Boolean);
  return stepFromSegments(segments.slice(segments.indexOf("start") + 1)) ?? "site";
}

/** Only the ads' own tags (utm_*, gclid, fbclid...): what the analytics read, and nothing else. */
export function campaignParams(search: string | URLSearchParams): URLSearchParams {
  const from = typeof search === "string" ? new URLSearchParams(search) : search;
  const kept = new URLSearchParams();
  for (const name of META_PARAMS) {
    const value = from.get(name);
    if (value) kept.set(name, value);
  }
  return kept;
}

function withQuery(path: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function stepAddress(locale: Locale, step: StartStep, search: string | URLSearchParams = ""): string {
  const base = localePath(locale, START_PATH);
  return withQuery(step === "site" ? base : `${base}/${step}`, campaignParams(search));
}

/**
 * Sign-up, then onboarding's website step with the address filled in and the
 * plan chosen: the same hand-over as the homepage field and /pricing's
 * buttons (lib/plans/features.ts signUpForPlan). `plan` is the card's
 * (start-plans.ts): free (or grow, Grow's free trial, when every Free place
 * is taken), grow, scale or grow_visibility - each a plan the onboarding plan
 * step already opens with, the bundle as a direct purchase.
 */
export function startSignUpHref(locale: Locale, domain: string, plan: string, search: string | URLSearchParams = ""): string {
  const website = new URLSearchParams({ domain, plan });
  const params = campaignParams(search);
  params.set("next", `${localePath(locale, "/onboarding/website")}?${website}`);
  return withQuery(localePath(locale, "/sign-up"), params);
}

/** The page about having a website built, at its first question. */
export function websiteCreationHref(locale: Locale, search: string | URLSearchParams = ""): string {
  return `${withQuery(localePath(locale, "/website-creation"), campaignParams(search))}#website-type`;
}
