/**
 * The deeper checks (15 Dec 2026): a strong website passes the basic rules
 * (a contact form, reviews, a blog...) and was offered nothing. These read
 * its main pages, not only the homepage, and look at how they work together.
 * Plain types, for any screen.
 *
 * Three steps, one folder each (step1 pages and links, step2 page content,
 * step3 Google Search Console). A step owns its folder and its words
 * (lib/i18n/improvement-checks/stepN.ts); everything else is shared.
 */

/** What is photographed as proof for a kind: a page as a visitor sees it, or nothing (the list says it all). */
export type DeepPicture = "none" | "page_desktop" | "page_mobile" | "home_desktop" | "home_mobile";

export type DeepMeta = {
  /** The website project focus it opens (shared.ts KIND_FOCUS). */
  focus: "performance" | "technical" | "experience" | "seo" | "conversion" | "functionality" | "review";
  picture: DeepPicture;
  /** Fewer facts than this left after the AI step's check: no problem to show. Default 1. */
  minRows?: number;
};

/**
 * One fact of the proof: a page, a link, a search. `text`, `detail` and `url`
 * are the customer's own words and addresses, shown as they are; `note` is a
 * key of the step's copy (ChecksCopy.notes), with {values}. Never a sentence
 * in one language in here: the dashboard has six.
 */
export type FactRow = {
  text: string;
  /** An address: shown in a fixed-width font. */
  mono?: boolean;
  detail?: string;
  /** For style "google": the address under the title. */
  url?: string;
  note?: string;
  values?: Record<string, string | number>;
};

/** "google" draws each row as a result in Google: title (text), address (url), description (detail). */
export type FactStyle = "list" | "google";

/** What every deeper finding keeps in its evidence (jsonb). */
export type FactsEvidence = {
  style: FactStyle;
  rows: FactRow[];
  /** How many there are in all; more than `rows` when the list was cut. */
  total: number;
  /**
   * True: the rows were found by comparing words, so the AI step must confirm
   * each one by meaning; what it does not confirm is dropped. False: measured
   * (an error page, a number from Google).
   */
  confirm: boolean;
};

/** Where on a page a link sits. Menus and footers repeat on every page; the body is what a page says itself. */
export type LinkPlace = "menu" | "footer" | "body";

export type PageLink = {
  /** Absolute, without #fragment. */
  url: string;
  /** pageKey(url): the same page whatever the address's form. */
  key: string;
  text: string;
  place: LinkPlace;
  /** Same website (with or without www). */
  internal: boolean;
};

/** One main page of the website, read. */
export type PageFacts = {
  /** The address that answered (after redirects). */
  url: string;
  key: string;
  /** "/wedding-videographer" */
  path: string;
  /** Two letters, from <html lang>; null when the page does not say. */
  lang: string | null;
  title: string | null;
  description: string | null;
  h1: string[];
  h2: string[];
  /** Visible words outside the menu, header and footer. */
  words: number;
  /** That text, at most 4000 characters. */
  text: string;
  links: PageLink[];
  /** Other language versions the page names itself (hreflang). */
  versions: { lang: string; url: string; key: string }[];
  /** A way to get in touch, book or buy in the page's own content, not only in the menu or footer. */
  action: boolean;
  form: boolean;
  reviews: boolean;
  questions: boolean;
  /** Pictures in a link that goes nowhere (href "#" or none), hidden ones left out. */
  deadPictures: number;
  noindex: boolean;
};
