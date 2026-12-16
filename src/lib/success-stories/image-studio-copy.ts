import { LOCALES, type Locale } from "@/lib/i18n/config";
import type { CaseStudyCopy } from "@/lib/marketing/case-study-image-studio";

import { CaseStudyError } from "./image-studio-fields";

/**
 * Every text on the Image Studio case study page, editable per language in
 * Admin -> Success stories -> Image Studio -> Page text (Daniel, 2026-12-11:
 * "I see very limited control, can I having like the full edit, replacing
 * text and everything is present on that page").
 *
 * The words written in code (lib/marketing/case-study-image-studio.ts and
 * lib/i18n/dec17-case-study.ts) stay the page's original text. What the owner saves is kept as CHANGES only, per
 * language and per field (case_studies.copy, migration 0116): a field he
 * did not change, or emptied, shows the original - so a correction made in
 * code still reaches every field he left alone. No machine translation: each
 * language is written by hand, as the rest of the case study.
 *
 * {date}-style markers are filled in on the page (dates, counts from the
 * October reading); a field may keep, move or drop them, but not invent new
 * ones. No server imports: the admin editor (a client component) uses this.
 */

/** How a field is edited: one line, a paragraph, paragraphs (a blank line between), or questions and answers. */
export type CopyKind = "line" | "text" | "list" | "faq";

export type FaqEntry = { q: string; a: string };
export type CopyValue = string | string[] | FaqEntry[];

export type CopyField = { path: string; label: string; kind: CopyKind };
export type CopySection = { id: string; title: string; where: string; fields: CopyField[] };

const line = (path: string, label: string): CopyField => ({ path, label, kind: "line" });
const text = (path: string, label: string): CopyField => ({ path, label, kind: "text" });
const list = (path: string, label: string): CopyField => ({ path, label, kind: "list" });

/**
 * The page from top to bottom, then its card and its Google listing. The
 * original report (the October reading) is one closed part of the page, under
 * "Data & transparency"; its sections say so. The figures are edited above
 * ("Headline figures"), and so are the latest report's numbers ("Search
 * report"), kept in the same column under their own key (image-studio-report.ts).
 */
export const COPY_SECTIONS: CopySection[] = [
  {
    id: "business",
    title: "The business card",
    where: "The dark card that opens the page",
    fields: [
      line("story.location", "On the picture"),
      line("story.bannerAlt", "Picture: description for screen readers"),
      line("story.businessEyebrow", "Small line"),
      text("story.businessText", "Text"),
      line("story.visitWebsite", "Website button"),
      line("story.businessProfile", "Profile button"),
      line("story.industryLabel", "Industry: label"),
      line("story.industry", "Industry"),
      line("story.journeyLabel", "Growth journey: label"),
      line("story.journey", "Growth journey"),
      line("story.platformLabel", "Website platform: label"),
    ],
  },
  {
    id: "top",
    title: "Title and introduction",
    where: "Beside the performance report",
    fields: [
      line("story.heroEyebrow", "Small line above the title"),
      line("story.heroTitle", "Title: first line"),
      line("story.heroAccent", "Title: second line, in italics"),
      text("story.heroText", "Introduction"),
      line("story.explore", "Main button"),
      line("story.visitStudio", "Website link"),
      line("story.heroNote", "Note under the buttons"),
    ],
  },
  {
    id: "report",
    title: "Performance report",
    where: "The figure, the small chart and the names of the four figures",
    fields: [
      line("story.reportLabel", "Label"),
      line("story.ongoing", "Tag"),
      line("story.moreClicks", "Under the large figure"),
      line("story.baseline", "Chart: first bar"),
      line("story.latest", "Chart: second bar"),
      line("story.clicks", "Clicks: name"),
      line("story.impressions", "Impressions: name"),
      line("story.position", "Average position: name"),
      line("story.ctr", "Click-through rate: name"),
      line("story.reportSource", "Source line"),
      line("story.reportPublished", "Date line"),
    ],
  },
  {
    id: "neutral",
    title: "Wording when growth is smaller",
    where: "Replaces the growth wording when the search report's numbers do not support it",
    fields: [
      text("story.neutral.heroText", "Introduction, when clicks have not more than doubled"),
      line("story.neutral.moreClicks", "Under the large figure, when clicks have not more than doubled"),
      line("story.neutral.reportTitle", "Growth journal title, when clicks have not more than doubled"),
      text("story.neutral.reportText", "Growth journal text, when impressions are not above the baseline"),
      line("story.neutral.heroAccent", "Title, second line, when clicks or impressions are not above the baseline"),
      line("story.neutral.resultsTitle", "Results heading, when clicks or impressions are not above the baseline"),
      line("story.neutral.strategyTitle", "Growth strategy heading, when clicks or impressions are not above the baseline"),
    ],
  },
  {
    id: "menu",
    title: "In this story",
    where: "The menu beside the story, and its box",
    fields: [
      line("story.menuTitle", "Heading"),
      line("story.menu.results", "Link 1"),
      line("story.menu.video", "Link 2"),
      line("story.menu.business", "Link to the business card"),
      line("story.menu.strategy", "Link 3"),
      line("story.menu.journal", "Link 4"),
      line("story.menu.evidence", "Link 5"),
      line("story.menu.faq", "Link 6"),
      line("story.motto", "RepGet's line (also above the two other calls to action)"),
      line("story.menuCta", "Box: text"),
    ],
  },
  {
    id: "performance",
    title: "Results",
    where: "The four figures and the before and after bars",
    fields: [
      line("story.resultsEyebrow", "Small line"),
      line("story.resultsTitle", "Heading"),
      text("story.resultsText", "Text"),
      line("story.resultsTag", "Tag"),
      line("story.compareTitle", "Bars: heading"),
      line("story.compareBaseline", "Bars: baseline"),
      line("story.compareLatest", "Bars: latest period"),
      text("story.compareNote", "Bars: note"),
    ],
  },
  {
    id: "video",
    title: "Video",
    where: "",
    fields: [
      line("story.videoEyebrow", "Small line"),
      line("story.videoTitle", "Heading"),
      text("story.videoText", "Text"),
      line("story.videoName", "The video's name, for screen readers"),
      line("story.videoLink", "Link to YouTube"),
    ],
  },
  {
    id: "strategy",
    title: "Growth strategy",
    where: "The five steps. Their numbers are the headline figures, while those keep their October labels",
    fields: [
      line("story.strategyEyebrow", "Small line"),
      line("story.strategyTitle", "Heading"),
      text("story.strategyText", "Text"),
      ...(["audit", "research", "plan", "create", "monitor"] as const).flatMap((step, index) => [
        line(`story.${step}.tag`, `Step ${index + 1}: tag`),
        line(`story.${step}.title`, `Step ${index + 1}: title`),
        line(`story.${step}.text`, `Step ${index + 1}: text`),
      ]),
      line("story.strategyCta", "Last row: text"),
      line("story.strategyLink", "Last row: button"),
    ],
  },
  {
    id: "journal",
    title: "Growth journal",
    where: "The timeline. Your monthly updates are added to it",
    fields: [
      line("story.journalEyebrow", "Small line"),
      line("story.journalTitle", "Heading"),
      line("story.begins.title", "First day: title"),
      text("story.begins.text", "First day: text"),
      line("story.engine.title", "First articles: title"),
      text("story.engine.text", "First articles: text"),
      line("story.doubled.title", "Latest report: title, when the month has no update"),
      text("story.doubled.text", "Latest report: text"),
      line("story.readUpdate", "Opens the rest of an update"),
      line("story.latestTag", "Box: tag"),
      line("story.latestTitle", "Box: heading"),
      text("story.latestText", "Box: text"),
      line("updated", "Box: updated line"),
      line("story.latestLink", "Box: button"),
    ],
  },
  {
    id: "evidence",
    title: "Data & transparency",
    where: "The table, and who owns Image Studio",
    fields: [
      line("story.evidenceEyebrow", "Small line"),
      line("story.evidenceTitle", "Heading"),
      line("story.dataTitle", "Table: title"),
      line("story.dataMetric", "Table column: metric"),
      line("story.dataBaseline", "Table column: baseline"),
      line("story.dataLatest", "Table column: latest"),
      line("story.dataClicks", "Table row: clicks"),
      line("story.dataImpressions", "Table row: impressions"),
      text("story.dataNote", "Table: note"),
      line("story.originalTitle", "Original report: title"),
      text("story.originalIntro", "Original report: introduction"),
      line("story.ownershipTitle", "Ownership: title"),
      text("story.ownershipText", "Ownership: text"),
    ],
  },
  {
    id: "original",
    title: "Original report: title",
    where: "Original report, at its top. The title is also the story's name on its cards",
    fields: [line("eyebrow", "Small line above the title"), text("title", "Title"), text("lede", "Introduction")],
  },
  {
    id: "client",
    title: "Original report: the client",
    where: "Who Image Studio is",
    fields: [
      line("clientTitle", "Heading"),
      list("client", "Paragraphs"),
      line("servicesLabel", "Services: label"),
      text("services", "Services"),
      line("buyersLabel", "Buyers: label"),
      text("buyers", "Buyers"),
    ],
  },
  {
    id: "start",
    title: "Original report: where the site started",
    where: "The starting point and the first audit",
    fields: [
      line("startTitle", "Heading"),
      text("startIntro", "Introduction"),
      line("baseline.clicks", "Clicks: label"),
      line("baseline.impressions", "Appearances: label"),
      line("baseline.position", "Position: label"),
      text("auditIntro", "Audit: introduction"),
      list("auditFindings", "Audit: findings (one per paragraph)"),
      text("aiStart", "AI assistants"),
    ],
  },
  {
    id: "done",
    title: "Original report: what RepGet did",
    where: "The three steps and the articles",
    fields: [
      line("doneTitle", "Heading"),
      line("steps.plan.when", "Step 1: date"),
      line("steps.plan.title", "Step 1: title"),
      text("steps.plan.body", "Step 1: text"),
      line("steps.articles.when", "Step 2: dates"),
      line("steps.articles.title", "Step 2: title"),
      text("steps.articles.body", "Step 2: text"),
      text("steps.articles.rest", "Step 2: the rest of the articles"),
      line("steps.ai.when", "Step 3: date"),
      line("steps.ai.title", "Step 3: title"),
      text("steps.ai.body", "Step 3: text"),
    ],
  },
  {
    id: "results",
    title: "Original report: first results",
    where: "The weekly chart, its table and the first reading",
    fields: [
      line("resultsTitle", "Heading"),
      line("chartTitle", "Chart: title"),
      text("chartLabel", "Chart: description for screen readers"),
      line("startMarker", "Chart: the first-day marker"),
      text("chartCaption", "Chart: caption"),
      line("showNumbers", "Button that shows the numbers"),
      line("columns.week", "Table column: week"),
      line("columns.clicks", "Table column: clicks"),
      line("columns.impressions", "Table column: appearances"),
      line("columns.position", "Table column: position"),
      text("resultsBody", "The first results"),
    ],
  },
  {
    id: "quote",
    title: "Original report: the owner's quote",
    where: "",
    fields: [line("quoteLabel", "Label"), text("quote", "Quote"), line("quoteBy", "Signature")],
  },
  {
    id: "next",
    title: "Original report: what comes next",
    where: "Hidden once a monthly update is published",
    fields: [line("nextTitle", "Heading"), list("next", "Paragraphs")],
  },
  {
    id: "sources",
    title: "Original report: sources",
    where: "The notes at its end",
    fields: [line("sourcesTitle", "Heading"), list("sources", "Notes (one per paragraph)")],
  },
  {
    id: "faq",
    title: "Questions and answers",
    where: "In an answer, [words](/pricing) or [words](https://...) makes a link. A question that uses {next} is hidden while no next update is set",
    fields: [line("story.faqEyebrow", "Small line"), line("faqTitle", "Heading"), text("story.faqText", "Text"), { path: "faq", label: "Questions", kind: "faq" }],
  },
  {
    id: "cta",
    title: "Call to action",
    where: "The dark box at the end",
    fields: [
      line("ctaTitle", "Heading"),
      text("ctaBody", "Text"),
      line("ctaPrimary", "Button (also in the menu's box)"),
      line("story.ctaNote", "Note under the button"),
    ],
  },
  {
    id: "card",
    title: "Card on /success-stories",
    where: "The story's card on the Success stories page and the homepage",
    fields: [line("card.label", "Label"), text("card.summary", "Summary"), line("card.cta", "Button"), line("card.meta", "Dates line")],
  },
  {
    id: "seo",
    title: "Google and social sharing",
    where: "The page's title and description in search results",
    fields: [line("metaTitle", "Page title"), text("metaDescription", "Description")],
  },
];

export const COPY_FIELDS: CopyField[] = COPY_SECTIONS.flatMap((section) => section.fields);
const FIELD_BY_PATH = new Map(COPY_FIELDS.map((field) => [field.path, field]));

/** The changes saved for one language, by field path ("steps.plan.body", "faq"). */
export type LocaleCopy = Partial<Record<string, CopyValue>>;
/** The changes saved, by language. */
export type CaseStudyCopyChanges = Partial<Record<Locale, LocaleCopy>>;

export const COPY_LIMITS = { line: 300, text: 3000, items: 20, faq: 30 } as const;

/** A field's value in a copy: undefined for a path it does not have. */
export function copyValue(copy: CaseStudyCopy, path: string): CopyValue | undefined {
  let node: unknown = copy;
  for (const key of path.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node as CopyValue | undefined;
}

function setValue(copy: Record<string, unknown>, path: string, value: CopyValue) {
  const keys = path.split(".");
  let node = copy;
  for (const key of keys.slice(0, -1)) node = node[key] as Record<string, unknown>;
  node[keys[keys.length - 1]] = value;
}

/** The original text with the saved changes of one language on top. */
export function withCopy(original: CaseStudyCopy, changes: LocaleCopy | null | undefined): CaseStudyCopy {
  if (!changes) return original;
  const copy = structuredClone(original) as unknown as Record<string, unknown>;
  for (const [path, value] of Object.entries(changes)) {
    const field = FIELD_BY_PATH.get(path);
    if (!field || value === undefined || !fits(field.kind, value)) continue;
    setValue(copy, path, value);
  }
  return copy as unknown as CaseStudyCopy;
}

function fits(kind: CopyKind, value: unknown): value is CopyValue {
  if (kind === "line" || kind === "text") return typeof value === "string" && value.trim() !== "";
  if (!Array.isArray(value) || value.length === 0) return false;
  if (kind === "list") return value.every((item) => typeof item === "string");
  return value.every((item) => item && typeof item === "object" && typeof item.q === "string" && typeof item.a === "string");
}

/** The {markers} a text uses. */
export function markers(value: CopyValue | undefined): Set<string> {
  const texts = typeof value === "string" ? [value] : (value ?? []).flatMap((item) => (typeof item === "string" ? [item] : [item.q, item.a]));
  return new Set(texts.flatMap((entry) => [...entry.matchAll(/\{(\w+)\}/g)].map((match) => match[1])));
}

/** A list field as the editor shows it: the items with a blank line between. */
export function listToText(items: string[]): string {
  return items.join("\n\n");
}

/** And back: paragraphs split on blank lines, each on one line. */
export function textToList(value: string): string[] {
  return value
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// Control characters (but not newline) never belong in the page's text.
const CONTROL = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g;
const oneLine = (value: unknown) => (typeof value === "string" ? value.replace(CONTROL, " ").replace(/\s+/g, " ").trim() : "");

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Checks and cleans what the editor sends: known fields only, in the site's
 * languages, within the limits, no new {markers}. Keeps only what differs
 * from the original text; an emptied field goes back to the original.
 * Throws CaseStudyError with a message for the form.
 */
export function cleanCopy(input: unknown, originals: Record<Locale, CaseStudyCopy>): CaseStudyCopyChanges {
  if (!input || typeof input !== "object") throw new CaseStudyError("The form could not be read. Reload the page and try again.");
  const out: CaseStudyCopyChanges = {};
  for (const locale of LOCALES) {
    const raw = (input as Record<string, unknown>)[locale];
    if (!raw || typeof raw !== "object") continue;
    const changes: LocaleCopy = {};
    for (const field of COPY_FIELDS) {
      const sent = (raw as Record<string, unknown>)[field.path];
      if (sent === undefined || sent === null) continue;
      const where = `${field.label} (${locale.toUpperCase()}, ${COPY_SECTIONS.find((section) => section.fields.includes(field))?.title})`;
      const value = cleanValue(field.kind, sent, where);
      if (value === null) continue;
      const original = copyValue(originals[locale], field.path);
      if (same(value, original)) continue;
      const allowed = markers(original);
      const unknown = [...markers(value)].filter((marker) => !allowed.has(marker));
      if (unknown.length > 0) {
        throw new CaseStudyError(
          `${where}: {${unknown[0]}} is not filled in here${allowed.size > 0 ? ` - it can use ${[...allowed].map((marker) => `{${marker}}`).join(", ")}` : ""}`,
        );
      }
      changes[field.path] = value;
    }
    if (Object.keys(changes).length > 0) out[locale] = changes;
  }
  return out;
}

/** The cleaned value, or null for an empty one (the original text shows). */
function cleanValue(kind: CopyKind, sent: unknown, where: string): CopyValue | null {
  if (kind === "line" || kind === "text") {
    const value = oneLine(sent);
    if (!value) return null;
    const max = kind === "line" ? COPY_LIMITS.line : COPY_LIMITS.text;
    if (value.length > max) throw new CaseStudyError(`${where}: keep it under ${max} characters`);
    return value;
  }
  if (!Array.isArray(sent)) throw new CaseStudyError(`${where}: the form could not be read. Reload the page and try again.`);
  if (kind === "list") {
    const items = sent.map(oneLine).filter(Boolean);
    if (items.length === 0) return null;
    if (items.length > COPY_LIMITS.items) throw new CaseStudyError(`${where}: up to ${COPY_LIMITS.items} paragraphs`);
    if (items.some((item) => item.length > COPY_LIMITS.text)) throw new CaseStudyError(`${where}: keep each paragraph under ${COPY_LIMITS.text} characters`);
    return items;
  }
  const entries = sent
    .map((entry) => (entry && typeof entry === "object" ? { q: oneLine((entry as FaqEntry).q), a: oneLine((entry as FaqEntry).a) } : { q: "", a: "" }))
    .filter((entry) => entry.q || entry.a);
  if (entries.length === 0) return null;
  if (entries.length > COPY_LIMITS.faq) throw new CaseStudyError(`${where}: up to ${COPY_LIMITS.faq} questions`);
  entries.forEach((entry, index) => {
    if (!entry.q) throw new CaseStudyError(`${where}: question ${index + 1} has an answer but no question`);
    if (!entry.a) throw new CaseStudyError(`${where}: question ${index + 1} has no answer`);
    if (entry.q.length > COPY_LIMITS.line || entry.a.length > COPY_LIMITS.text) {
      throw new CaseStudyError(`${where}: question ${index + 1} is too long (question ${COPY_LIMITS.line}, answer ${COPY_LIMITS.text} characters)`);
    }
  });
  return entries;
}

/** Only the known fields of a stored value that still fit their kind (the database is read as it is). */
export function readCopy(stored: unknown): CaseStudyCopyChanges {
  if (!stored || typeof stored !== "object") return {};
  const out: CaseStudyCopyChanges = {};
  for (const locale of LOCALES) {
    const raw = (stored as Record<string, unknown>)[locale];
    if (!raw || typeof raw !== "object") continue;
    const changes: LocaleCopy = {};
    for (const [path, value] of Object.entries(raw as Record<string, unknown>)) {
      const field = FIELD_BY_PATH.get(path);
      if (field && fits(field.kind, value)) changes[path] = value;
    }
    if (Object.keys(changes).length > 0) out[locale] = changes;
  }
  return out;
}
