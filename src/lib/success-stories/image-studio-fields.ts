import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import type { CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";

import type { CaseStudyCopyChanges } from "./image-studio-copy";

/**
 * The parts of the Image Studio case study the owner edits himself in
 * Admin -> Success stories -> Image Studio (client, 2026-12-08: "I need to be
 * able to edit also image studio success story, I want to upload the info
 * after 1 month of using repget"):
 *
 * - the headline figures (value + label in every language), shown on the
 *   story page, the /success-stories card and - the ones marked "on the
 *   card" - the homepage's Image Studio card, with the card's note;
 * - the page's "updated" and "next update" dates;
 * - the monthly updates, newest first on the page.
 *
 * He writes every language himself (no machine translation): a language left
 * empty shows the English text. Numbers are typed, never filled in from
 * Search Console. No server imports: the admin editor (a client component)
 * reads the limits; the server applies them on every save (clean* below).
 */

/** One text in every language the site has; a missing or empty language shows English. */
export type LocalizedText = Partial<Record<Locale, string>>;

/** One headline figure: "291" over "keywords researched on day one". */
export type StoryFigure = {
  /** As typed: "291", "≈ 71". The same in every language. */
  value: string;
  /** Under the value on the story page and the /success-stories card. */
  label: LocalizedText;
  /** The shorter label on the homepage card; empty shows `label`. */
  cardLabel: LocalizedText;
  /** On the homepage's Image Studio card (at most CASE_STUDY_LIMITS.cardFigures). */
  onCard: boolean;
};

/** A figure in a monthly update: value and label only. */
export type UpdateFigure = { value: string; label: LocalizedText };

/** The case study's one settings row. */
export type CaseStudySettings = {
  figures: StoryFigure[];
  /** The line under the homepage card's figures ("Published baseline, October 2026. ..."). */
  cardNote: LocalizedText;
  /** YYYY-MM-DD: "Updated ..." under the page's title, and its dateModified. */
  updatedOn: string;
  /** YYYY-MM-DD, or null for no "next update" line. */
  nextUpdate: string | null;
};

/** One month's update. */
export type MonthlyUpdate = {
  id: string;
  /** YYYY-MM: the month it reports on. One update per month. */
  month: string;
  title: LocalizedText;
  /** Plain text; a blank line starts a new paragraph. */
  body: LocalizedText;
  figures: UpdateFigure[];
  /** Drafts are shown only on the admin preview. */
  published: boolean;
  updatedAt: Date;
};

/** As the editor sends a monthly update (id: null for a new one). */
export type MonthlyUpdateInput = Omit<MonthlyUpdate, "id" | "updatedAt">;

export const IMAGE_STUDIO_KEY = "image-studio";

export const CASE_STUDY_LIMITS = {
  figures: 6,
  cardFigures: 3,
  value: 24,
  label: 120,
  cardLabel: 60,
  cardNote: 200,
  updateTitle: 140,
  updateBody: 5000,
  updateFigures: 6,
} as const;

/** The first month an update can report on: RepGet started on imagestudio.com on 1 October 2026. */
export const FIRST_UPDATE_MONTH = "2026-10";

export class CaseStudyError extends Error {}

/** The text in `locale`, or the English one when that language is empty. */
export function inLocale(text: LocalizedText | null | undefined, locale: Locale): string {
  return text?.[locale]?.trim() || text?.[DEFAULT_LOCALE]?.trim() || "";
}

/** The languages that have their own words (English included). */
export function writtenLocales(text: LocalizedText): Locale[] {
  return LOCALES.filter((locale) => Boolean(text[locale]?.trim()));
}

/** Paragraphs of a plain-text body: split on blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH.test(value);
}

// Control characters (but not tab or newline) never belong in a label.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function text(value: unknown, { multiline = false } = {}): string {
  if (typeof value !== "string") return "";
  const cleaned = value.replace(/\r\n?/g, "\n").replace(CONTROL, "");
  return (multiline ? cleaned.replace(/\n{3,}/g, "\n\n") : cleaned.replace(/\s+/g, " ")).trim();
}

/**
 * Keeps the site's languages only, each trimmed, empty ones dropped. `what`
 * names the field in an error; English is required when `required`.
 */
function localized(value: unknown, what: string, max: number, { required = false, multiline = false } = {}): LocalizedText {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const out: LocalizedText = {};
  for (const locale of LOCALES) {
    const cleaned = text(source[locale], { multiline });
    if (!cleaned) continue;
    if (cleaned.length > max) throw new CaseStudyError(`${what} (${locale.toUpperCase()}): keep it under ${max} characters`);
    out[locale] = cleaned;
  }
  if (required && !out[DEFAULT_LOCALE]) throw new CaseStudyError(`${what}: the English text is required (other languages show it when empty)`);
  return out;
}

function value(raw: unknown, what: string): string {
  const cleaned = text(raw);
  if (!cleaned) throw new CaseStudyError(`${what}: type the value`);
  if (cleaned.length > CASE_STUDY_LIMITS.value) throw new CaseStudyError(`${what}: keep the value under ${CASE_STUDY_LIMITS.value} characters`);
  return cleaned;
}

/** A figure row the editor left completely empty, which is dropped rather than refused. */
function blankFigure(raw: Record<string, unknown>): boolean {
  const texts = (entry: unknown) => (entry && typeof entry === "object" ? Object.values(entry as Record<string, unknown>) : []);
  return !text(raw.value) && [...texts(raw.label), ...texts(raw.cardLabel)].every((entry) => !text(entry));
}

/** Checks and cleans the figures, the card's note and the dates. Throws CaseStudyError with a message for the form. */
export function cleanSettings(input: unknown): CaseStudySettings {
  if (!input || typeof input !== "object") throw new CaseStudyError("The form could not be read. Reload the page and try again.");
  const raw = input as Record<string, unknown>;
  const rows = (Array.isArray(raw.figures) ? raw.figures : []).filter(
    (figure): figure is Record<string, unknown> => Boolean(figure) && typeof figure === "object" && !blankFigure(figure as Record<string, unknown>),
  );
  if (rows.length === 0) throw new CaseStudyError("Keep at least one headline figure");
  if (rows.length > CASE_STUDY_LIMITS.figures) throw new CaseStudyError(`Up to ${CASE_STUDY_LIMITS.figures} headline figures`);
  const figures = rows.map((figure, index) => ({
    value: value(figure.value, `Figure ${index + 1}`),
    label: localized(figure.label, `Figure ${index + 1} label`, CASE_STUDY_LIMITS.label, { required: true }),
    cardLabel: localized(figure.cardLabel, `Figure ${index + 1} card label`, CASE_STUDY_LIMITS.cardLabel),
    onCard: figure.onCard === true,
  }));
  if (figures.filter((figure) => figure.onCard).length > CASE_STUDY_LIMITS.cardFigures) {
    throw new CaseStudyError(`The homepage card has room for ${CASE_STUDY_LIMITS.cardFigures} figures: untick the others`);
  }
  if (!isIsoDay(raw.updatedOn)) throw new CaseStudyError("Updated on: choose a date");
  const nextUpdate = raw.nextUpdate === null || raw.nextUpdate === "" || raw.nextUpdate === undefined ? null : raw.nextUpdate;
  if (nextUpdate !== null && !isIsoDay(nextUpdate)) throw new CaseStudyError("Next update: choose a date, or leave it empty");
  if (nextUpdate !== null && nextUpdate <= raw.updatedOn) throw new CaseStudyError("Next update: choose a date after the update date");
  return {
    figures,
    cardNote: localized(raw.cardNote, "Card note", CASE_STUDY_LIMITS.cardNote),
    updatedOn: raw.updatedOn,
    nextUpdate,
  };
}

/** The month after `now`'s, as YYYY-MM: an update can be drafted a month ahead, no further. */
export function lastAllowedMonth(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toISOString().slice(0, 7);
}

/** Checks and cleans one monthly update. Throws CaseStudyError with a message for the form. */
export function cleanMonthlyUpdate(input: unknown, now = new Date()): MonthlyUpdateInput {
  if (!input || typeof input !== "object") throw new CaseStudyError("The form could not be read. Reload the page and try again.");
  const raw = input as Record<string, unknown>;
  if (!isMonth(raw.month)) throw new CaseStudyError("Month: choose the month the update reports on");
  if (raw.month < FIRST_UPDATE_MONTH) throw new CaseStudyError("Month: RepGet started on Image Studio in October 2026 - choose that month or a later one");
  if (raw.month > lastAllowedMonth(now)) throw new CaseStudyError("Month: choose this month or the next one at the latest");
  const rows = (Array.isArray(raw.figures) ? raw.figures : []).filter(
    (figure): figure is Record<string, unknown> => Boolean(figure) && typeof figure === "object" && !blankFigure(figure as Record<string, unknown>),
  );
  if (rows.length > CASE_STUDY_LIMITS.updateFigures) throw new CaseStudyError(`Up to ${CASE_STUDY_LIMITS.updateFigures} figures in an update`);
  return {
    month: raw.month,
    title: localized(raw.title, "Title", CASE_STUDY_LIMITS.updateTitle, { required: true }),
    body: localized(raw.body, "Text", CASE_STUDY_LIMITS.updateBody, { required: true, multiline: true }),
    figures: rows.map((figure, index) => ({
      value: value(figure.value, `Figure ${index + 1}`),
      label: localized(figure.label, `Figure ${index + 1} label`, CASE_STUDY_LIMITS.label, { required: true }),
    })),
    published: raw.published === true,
  };
}

/** Everything the story page draws from the database: the settings and the monthly updates (newest first). */
export type ImageStudioStory = {
  settings: CaseStudySettings;
  updates: MonthlyUpdate[];
  /** The page text changed in the admin (image-studio-copy.ts); none: the text written in code. */
  copy?: CaseStudyCopyChanges;
  /** The latest search report's numbers (image-studio-report.ts); none: the ones written in code. */
  report?: CaseStudyReportNumbers;
};

/** `lang="en"` for a text shown in English on a page in another language (its own language was left empty). */
export function fallbackLang(text: LocalizedText | null | undefined, locale: Locale): "en" | undefined {
  return locale !== DEFAULT_LOCALE && !text?.[locale]?.trim() && text?.[DEFAULT_LOCALE]?.trim() ? "en" : undefined;
}
