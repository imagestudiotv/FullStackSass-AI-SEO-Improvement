import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { BLOCK_IDS, isTldrHeading } from "@/lib/articles/article-blocks";
import { bannerFields } from "@/lib/articles/blocks/banner-fields";
import { BANNER_KINDS, bannerMarker, type BannerKind } from "@/lib/articles/blocks/banner-html";
import type { PagePerformance } from "@/lib/articles/decay";
import type { AssessmentCheck } from "@/lib/articles/guard-types";
import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import type { ReviewFields } from "@/lib/articles/review";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { applyTableOfContents } from "@/lib/articles/toc";
import { comparableLinkUrl } from "@/lib/backlinks/follow";

/**
 * What a refresh or a rewrite of an existing article keeps (the safer writer,
 * lib/articles/article-guard.ts). The job used to write every one from zero:
 * the writer never saw the text it replaced, and what a person had changed by
 * hand, the address of a live page and the article's own pictures were lost.
 *
 * Three pure parts: what people changed since RepGet last wrote the article
 * (personEdits), what the writer is told (rewriteInstruction), and what is put
 * back into the new text in code, or reported when it cannot be
 * (keepFromCurrent). The database half is lib/articles/rewrite-context.ts.
 */

/** "refresh": the same article brought up to date. "rewrite": may be restructured. */
export type RewriteMode = "refresh" | "rewrite";

/**
 * The job's operation, from its event. `operation` is absent on older events
 * and on a second try RepGet makes by itself: after a failure that try keeps
 * as much as possible, otherwise it is the full rewrite it always was.
 */
export function rewriteModeOf(data: { operation?: unknown; previousStatus?: unknown }): RewriteMode {
  if (data.operation === "refresh" || data.operation === "rewrite") return data.operation;
  return data.previousStatus === "failed" || data.previousStatus === "queued" || data.previousStatus === "generating" ? "refresh" : "rewrite";
}

export type PersonEdits = {
  /** False when the text RepGet last wrote is not on record: then nobody can say which words are a person's. */
  known: boolean;
  /** Passages a person added or reworded, as they read now. */
  added: string[];
  /** Passages of the generated text a person took out or reworded. */
  removed: string[];
  /** Most of the text is a person's. */
  heavy: boolean;
  /** Links a person added by hand, to be carried like the partner links. */
  links: { url: string; anchor: string }[];
  /** Whether a person changed the search description; null when not on record. */
  metaEdited: boolean | null;
  banners: Record<BannerKind, "same" | "edited" | "removed">;
};

export type RewriteContext = {
  mode: RewriteMode;
  current: ReviewFields;
  /** The text the writer reads: no pictures, links, designed blocks or lists built in code. */
  text: string;
  /** The text was longer than the writer is given. */
  cut: boolean;
  /** It is, or was, a page on the customer's site. */
  live: { url: string | null; everLive: boolean };
  edits: PersonEdits;
  /** Measured by Google, or null. Never an explanation. */
  performance: PagePerformance | null;
};

/* ------------------------------- reading -------------------------------- */

const MAX_TEXT = 60_000;
const MAX_ADDED = 30;
const MAX_ADDED_CHARS = 12_000;
const MAX_REMOVED = 20;
/** Shorter ones (a table cell, "Yes") say too little to look for. */
const MIN_PASSAGE = 20;

type Api = cheerio.CheerioAPI;

const END_BLOCK_IDS: ReadonlySet<string> = new Set([BLOCK_IDS.contactCard, BLOCK_IDS.sources, BLOCK_IDS.recommended]);

const spaced = (text: string) => text.replace(/\s+/g, " ").trim();
/** For comparing words only: case, accents' encoding, punctuation and spaces do not count. */
const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The writing itself: without what the job builds in code and adds again. */
function writtenText(html: string): Api {
  const $ = cheerio.load(applyTableOfContents(html, { enabled: false }), null, false);
  $(`${DESIGNED_BLOCK_SELECTOR}, ${HTML_BLOCK_SELECTOR}, img`).remove();
  for (const heading of $("h2").toArray()) {
    if (!END_BLOCK_IDS.has($(heading).attr("id") ?? "")) continue;
    $(heading).nextUntil("h2").remove();
    $(heading).remove();
  }
  return $;
}

/** The current article as the writer reads it. */
export function rewriteText(html: string): { text: string; cut: boolean } {
  const $ = writtenText(html);
  $("a").each((_, link) => { $(link).replaceWith($(link).contents()); });
  $("[id]").removeAttr("id");
  $("p").each((_, el) => { if (!$(el).text().trim()) $(el).remove(); });
  const text = $.html().trim();
  if (text.length <= MAX_TEXT) return { text, cut: false };
  const end = text.lastIndexOf("</p>", MAX_TEXT);
  return { text: text.slice(0, end > 0 ? end + 4 : MAX_TEXT), cut: true };
}

const PASSAGES = "h2, h3, h4, p, li, td, th, blockquote";

/** Each heading, paragraph, list item and cell that holds words of its own. */
function passages($: Api): string[] {
  return $(PASSAGES)
    .toArray()
    .filter((el) => $(el).find(PASSAGES).length === 0)
    .map((el) => spaced($(el).text()))
    .filter(Boolean);
}

const bannerOf = ($: Api, kind: BannerKind) => $(`aside[data-repget-block="${bannerMarker(kind)}"]`).first();

function bannerChange(before: Api, after: Api, kind: BannerKind): "same" | "edited" | "removed" {
  const old = bannerOf(before, kind);
  const now = bannerOf(after, kind);
  if (!old.length) return "same";
  if (!now.length) return "removed";
  return JSON.stringify(bannerFields(before.html(old))) === JSON.stringify(bannerFields(after.html(now))) ? "same" : "edited";
}

/**
 * What people changed since RepGet last wrote the article. `generated` is the
 * version that run saved; null when none is on record, and then nothing is
 * claimed about who wrote what.
 */
export function personEdits(generated: { bodyHtml: string | null; metaDescription?: string | null } | null, current: ReviewFields): PersonEdits {
  const none: PersonEdits = { known: false, added: [], removed: [], heavy: false, links: [], metaEdited: null, banners: { header: "same", footer: "same" } };
  if (!generated?.bodyHtml || !current.bodyHtml) return none;
  const before = passages(writtenText(generated.bodyHtml));
  const after = passages(writtenText(current.bodyHtml));
  const wrote = new Set(before.map(fold));
  const reads = new Set(after.map(fold));
  const added = after.filter((passage) => !wrote.has(fold(passage)));
  const chars = (list: string[]) => list.reduce((sum, passage) => sum + passage.length, 0);

  const kept: string[] = [];
  let room = MAX_ADDED_CHARS;
  for (const passage of added) {
    if (kept.length >= MAX_ADDED || passage.length > room) break;
    kept.push(passage);
    room -= passage.length;
  }

  const $before = cheerio.load(generated.bodyHtml, null, false);
  const $after = cheerio.load(current.bodyHtml, null, false);
  const hadLinks = new Set($before("a[href]").toArray().map((el) => comparableLinkUrl($before(el).attr("href") ?? "")));
  const links: PersonEdits["links"] = [];
  // Links inside a designed or custom block come and go with the block.
  $after(`${DESIGNED_BLOCK_SELECTOR}, ${HTML_BLOCK_SELECTOR}`).remove();
  for (const el of $after("a[href]").toArray()) {
    const url = $after(el).attr("href") ?? "";
    const anchor = spaced($after(el).text());
    if (!/^https?:\/\//i.test(url) || !anchor || hadLinks.has(comparableLinkUrl(url)) || links.length >= 10) continue;
    if (!links.some((link) => comparableLinkUrl(link.url) === comparableLinkUrl(url))) links.push({ url, anchor });
  }
  const $now = cheerio.load(current.bodyHtml, null, false);
  return {
    known: true,
    added: kept,
    removed: before.filter((passage) => !reads.has(fold(passage))).map((passage) => passage.slice(0, 300)).slice(0, MAX_REMOVED),
    heavy: chars(added) > chars(after) * 0.6,
    links,
    metaEdited: generated.metaDescription === undefined ? null : (generated.metaDescription ?? "") !== (current.metaDescription ?? ""),
    banners: { header: bannerChange($before, $now, "header"), footer: bannerChange($before, $now, "footer") },
  };
}

/* ------------------------------- the prompt ------------------------------ */

/** What the outline and the body writer are told about the article they replace. */
export function rewriteInstruction(context: RewriteContext, part: "outline" | "body"): string {
  const { edits, performance } = context;
  const task = context.mode === "refresh"
    ? part === "outline"
      ? "This is a REFRESH of an article that already exists, given below. Plan the same article: keep its sections, their order and their headings, and everything in it that is still right. Change, add or drop a section only where the brief or its evidence shows something outdated, wrong or missing."
      : "This is a REFRESH of an article that already exists, given below. Keep its structure, wording and level of detail wherever they are still right. Change only what the brief or its evidence shows to be outdated, wrong or missing, and what breaks a rule of this brief."
    : part === "outline"
      ? "This is a REWRITE of an article that already exists, given below. It stays about the same subject and answers the same question. You may restructure it, but plan a place for every useful fact in it and for every passage a person wrote."
      : "This is a REWRITE of an article that already exists, given below. It stays about the same subject and answers the same question. Follow the new structure, and keep every useful fact of the current text that this brief does not contradict.";
  const lines = [
    task,
    "The current text is not a source. A price, condition, offer, figure or statement about another company in it stays only when the brief or its evidence supports it, or when it stands in a passage a person wrote. Do not mention that the article was updated.",
    dataBlock("site_data", `The current article${context.cut ? " (its end is not shown)" : ""}:\n${context.text}`),
  ];
  if (!edits.known) {
    lines.push("Parts of the current text may have been written or corrected by a person, and it is not known which. Keep specific statements about the business as they are worded unless the brief contradicts them.");
  } else {
    if (edits.heavy) lines.push("Most of the current text was written by a person. Keep their wording throughout; reorder, correct or complete it, do not rephrase it.");
    if (edits.added.length) {
      lines.push(
        "A person at the business wrote or corrected the passages in the next block. Keep each one word for word, in a place where it fits.",
        dataBlock("site_data", JSON.stringify({ passages_a_person_wrote: edits.added })),
      );
    }
    if (edits.removed.length) {
      lines.push(
        "A person took the passages in the next block out, or replaced them. Do not bring them back, in these or other words.",
        dataBlock("site_data", JSON.stringify({ passages_a_person_removed: edits.removed })),
      );
    }
  }
  if (performance) {
    lines.push(
      `Google's own figures for this page are in the next block: two periods of ${performance.days} days. They say what changed, not why: never state or imply a reason for them, and never mention them in the article. Use them only to decide how much attention the opening, the headings and the completeness of the answer need.`,
      dataBlock("site_data", JSON.stringify({ search_performance: performance })),
    );
  }
  lines.push("Pictures, designed boxes and the required links of the current article are put back after writing. Do not describe, announce or recreate them.", dataRule("site_data"));
  return lines.join("\n");
}

/**
 * For the two corrections after the writing (evidence-correction.ts,
 * format.ts): the passages a person wrote, and that they are not theirs to
 * change. `rule` is for the instructions, `block` for the material. Null when
 * there are none.
 */
export function personPassages(rewrite: RewriteContext | null | undefined): { rule: string; block: string } | null {
  if (!rewrite?.edits.added.length) return null;
  return {
    rule: "A person at the business wrote the passages in passages_a_person_wrote. Where the draft has one, leave it word for word as it is, whatever the findings or the rules above say about it: a person decides about those. Correct the text around it.",
    block: dataBlock("site_data", JSON.stringify({ passages_a_person_wrote: rewrite.edits.added })),
  };
}

/* ------------------------------ putting back ----------------------------- */

type Section = { heading: string; head: Element | null; items: Element[]; open: boolean };

/**
 * The top level of the article as sections. `open`: things may be placed in
 * it - not in the TL;DR, the FAQ or the lists built in code.
 */
function sectionsOf($: Api): Section[] {
  const all: Section[] = [{ heading: "", head: null, items: [], open: true }];
  for (const el of $.root().children().toArray() as Element[]) {
    if (el.name === "h2") {
      const text = spaced($(el).text());
      const id = $(el).attr("id") ?? "";
      all.push({ heading: fold(text), head: el, items: [], open: id !== BLOCK_IDS.tldr && !isTldrHeading(text) && !END_BLOCK_IDS.has(id) });
    } else all.at(-1)!.items.push(el);
  }
  for (const section of all) {
    const questions = section.items.filter((el) => el.name === "h3" && $(el).text().trim().endsWith("?")).length;
    if (questions >= 2) section.open = false;
  }
  return all;
}

type Piece = { kind: "picture" | "html_block"; html: string; key: string; section: string; order: number; share: number };

const pictureKey = (src: string) => `picture:${src.split("?")[0]}`;
const blockKey = (text: string, html: string) => `block:${fold(text) || html.replace(/\s+/g, "")}`;

/** The pictures and the customer's own HTML blocks of a text, with where they stand. */
function piecesOf($: Api): Piece[] {
  const sections = sectionsOf($);
  const found: Piece[] = [];
  sections.forEach((section, index) => {
    section.items.forEach((item, at) => {
      const share = (at + 1) / section.items.length;
      const order = sections.length > 1 ? index / (sections.length - 1) : 0;
      const place = { section: section.heading, order, share };
      for (const block of [...($(item).is(HTML_BLOCK_SELECTOR) ? [item] : []), ...$(item).find(HTML_BLOCK_SELECTOR).toArray()]) {
        const html = $.html(block);
        found.push({ kind: "html_block", html, key: blockKey($(block).text(), html), ...place });
      }
      for (const img of [...(item.name === "img" ? [item] : []), ...$(item).find("img").toArray()]) {
        const src = $(img).attr("src") ?? "";
        // A picture inside a designed or custom block belongs to the block.
        if (!/^https:\/\//i.test(src) || $(img).closest("[data-repget-block]").length) continue;
        found.push({ kind: "picture", html: $.html(img), key: pictureKey(src), ...place });
      }
    });
  });
  return found;
}

/** How many new pictures a rewrite still has to make: the article's own come back (keepFromCurrent). */
export function picturesToMake(context: RewriteContext | null | undefined, wanted: number): number {
  if (!context?.current.bodyHtml) return wanted;
  const has = piecesOf(cheerio.load(context.current.bodyHtml, null, false)).filter((piece) => piece.kind === "picture").length;
  return Math.max(0, wanted - has);
}

/** Puts a piece where it stood: in the section of the same name, else as far down the article. */
function place($: Api, piece: Piece): { sameSection: boolean } {
  const sections = sectionsOf($);
  const same = sections.find((section) => section.open && section.heading === piece.section && (section.head || section.items.length));
  const open = sections.filter((section) => section.open && section.items.some((el) => el.name === "p"));
  const target = same ?? open[Math.min(open.length - 1, Math.round(piece.order * (open.length - 1)))];
  if (!target) {
    $.root().append(piece.html);
    return { sameSection: false };
  }
  // After an element of the text, never straight after a heading.
  let at = Math.min(target.items.length - 1, Math.max(0, Math.round(piece.share * target.items.length) - 1));
  while (at + 1 < target.items.length && /^h\d$/.test(target.items[at]!.name)) at += 1;
  const after = target.items[at] ?? target.head;
  if (after) $(after).after(piece.html);
  else $.root().append(piece.html);
  return { sameSection: Boolean(same) };
}

export type KeptResult = {
  html: string;
  slug: string | null;
  metaDescription: string | null;
  /** What could not be kept, or needs a look: for the article's assessment. */
  findings: AssessmentCheck[];
  /** Addresses inside what was put back, so the link checks allow them as the article's own. */
  links: string[];
  kept: { pictures: number; htmlBlocks: number };
};

/**
 * The new text with what the current article must not lose. Run on the
 * assembled article, after the banners and before the checks and the save.
 * Nothing disappears silently: what could not be kept is a finding.
 */
export function keepFromCurrent(input: {
  context: RewriteContext;
  next: { html: string; slug: string; metaDescription: string };
  /** Partner, team and hand-made links the current text has (CarriedLink.inText). */
  carriedUrls: readonly string[];
  siteHosts?: ReadonlySet<string>;
}): KeptResult {
  const { context, next } = input;
  const { current, edits } = context;
  const findings: AssessmentCheck[] = [];
  const warn = (component: AssessmentCheck["component"], code: string, field: AssessmentCheck["field"], detail: string, excerpt: string | null = null) =>
    findings.push({ component, status: "warning", code, field, detail, excerpt: excerpt?.slice(0, 200) ?? null });

  // An address people and Google know never changes with the text. A live page whose slug was left to the website keeps none.
  const slug = current.slug || (context.live.everLive ? null : next.slug);
  const keepMeta = Boolean(current.metaDescription) && (edits.metaEdited === true || (edits.metaEdited === null && context.mode === "refresh"));

  const $old = cheerio.load(current.bodyHtml ?? "", null, false);
  const $ = cheerio.load(next.html, null, false);
  const pieces = piecesOf($old);
  const present = new Set(piecesOf($).map((piece) => piece.key));
  const links: string[] = [];
  for (const piece of pieces) {
    if (present.has(piece.key)) continue;
    present.add(piece.key);
    const { sameSection } = place($, piece);
    if (piece.kind !== "html_block") continue;
    const $piece = cheerio.load(piece.html, null, false);
    for (const link of $piece("a[href]").toArray()) links.push($piece(link).attr("href") ?? "");
    if (!sameSection) warn("media", "html_block_moved", "body", "The article's own HTML block was kept, but its section is gone: check that it stands in a fitting place.", spaced($piece.root().text()));
  }

  for (const kind of BANNER_KINDS) {
    if (edits.banners[kind] === "same") continue;
    const now = bannerOf($, kind);
    if (edits.banners[kind] === "removed") now.remove();
    else if (now.length) {
      const own = $old.html(bannerOf($old, kind));
      now.replaceWith(own);
      const $own = cheerio.load(own, null, false);
      for (const link of $own("a[href]").toArray()) links.push($own(link).attr("href") ?? "");
    } else warn("media", "banner_not_kept", "banner", `A person had changed the ${kind} banner, and the new text has none.`);
  }

  const html = sanitizeHtml($.html(), { siteHosts: input.siteHosts });
  const $saved = cheerio.load(html, null, false);
  const saved = new Set(piecesOf($saved).map((piece) => piece.key));
  const expected = [...new Map(pieces.map((piece) => [piece.key, piece])).values()];
  for (const piece of expected.filter((piece) => !saved.has(piece.key))) {
    warn("media", piece.kind === "picture" ? "picture_not_kept" : "html_block_not_kept", "body",
      piece.kind === "picture" ? "A picture of the current article is missing from the new text." : "The article's own HTML block is missing from the new text.");
  }

  const linked = new Set($saved("a[href]").toArray().map((el) => comparableLinkUrl($saved(el).attr("href") ?? "")));
  for (const url of input.carriedUrls) {
    if (!linked.has(comparableLinkUrl(url))) warn("links", "carried_link_missing", "body", "A link the current article carries is missing from the new text.", url);
  }

  const reads = ` ${passages($saved).map(fold).join(" ")} `;
  const lost = edits.added.filter((passage) => passage.length >= MIN_PASSAGE && !reads.includes(` ${fold(passage)} `));
  for (const passage of lost.slice(0, 5)) warn("format", "person_edit_missing", "body", "Words a person had written are not in the new text as they were.", passage);
  const back = edits.removed.filter((passage) => passage.length >= MIN_PASSAGE * 2 && reads.includes(` ${fold(passage)} `));
  for (const passage of back.slice(0, 5)) warn("format", "person_removal_undone", "body", "The new text brings back words a person had taken out.", passage);
  if (context.cut) warn("format", "rewrite_source_cut", "body", "The current article was too long to give to the writer whole: compare its end with the new text.");

  const kept = expected.filter((piece) => saved.has(piece.key));
  return {
    html, slug,
    metaDescription: keepMeta ? current.metaDescription : next.metaDescription,
    findings,
    links: [...new Set(links.filter((url) => /^https?:\/\//i.test(url)))],
    kept: { pictures: kept.filter((piece) => piece.kind === "picture").length, htmlBlocks: kept.filter((piece) => piece.kind === "html_block").length },
  };
}
