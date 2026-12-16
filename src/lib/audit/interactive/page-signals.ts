import type { CheerioAPI } from "cheerio";

/**
 * Extra facts the interactive audit reads from a page's markup (Dec 12
 * ticket: AI search readiness and Local checks).
 *
 * Read from the SAME parse the crawler already does (lib/websites/crawl.ts),
 * before it strips <script> elements - JSON-LD lives in script tags, so this
 * is the only moment it exists. No extra request, no paid API.
 *
 * Everything is optional on PageSnapshot (`auditSignals?`), so a snapshot
 * stored before this existed still reads, and every reader treats a missing
 * value as "not seen" rather than as a failure.
 */

export type AuditSignals = {
  /** Every schema.org @type found in JSON-LD (and microdata itemtype), de-duplicated. */
  schemaTypes: string[];
  /** The Organization / LocalBusiness entity's own name, when one is declared. */
  entityName: string | null;
  /** How many sameAs profile links the entity declares (social, Wikipedia, Google Business). */
  sameAsCount: number;
  /** A telephone declared in structured data, digits only. */
  schemaPhone: string | null;
  /** True when structured data declares a postal address. */
  schemaAddress: boolean;
  /** Phone numbers linked with tel:, digits only, at most 5. */
  telLinks: string[];
  /** True when the page has an <address> element or a microdata PostalAddress. */
  addressElement: boolean;
  /** True when the page links to, or embeds, Google Maps / a Google Business profile. */
  mapsLink: boolean;
  /** True when a responsive viewport meta tag is present. */
  viewport: boolean;
  /** What the page says about itself when its link is shared. Absent on signals read before 16 Dec. */
  share?: ShareTags;
};

/** The page's own og: and twitter: tags, as written (null: the tag is missing or empty). */
export type ShareTags = {
  ogTitle: string | null;
  ogDescription: string | null;
  /** As written: may be relative, the reader resolves it (build.ts). */
  ogImage: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
};

/** Reads one meta tag, whichever of property= and name= the site used. */
function metaTag($: CheerioAPI, key: string, max: number): string | null {
  const value = $(`meta[property="${key}"], meta[name="${key}"]`).first().attr("content")?.trim().replace(/\s+/g, " ");
  return value ? value.slice(0, max) : null;
}

/** Hosts and paths that point at a Google Business profile or its map. */
const MAPS_PATTERNS = [
  /^https?:\/\/(?:www\.)?google\.[a-z.]+\/maps/i,
  /^https?:\/\/maps\.google\.[a-z.]+/i,
  /^https?:\/\/maps\.app\.goo\.gl\//i,
  /^https?:\/\/goo\.gl\/maps/i,
  /^https?:\/\/g\.page\//i,
  /^https?:\/\/business\.google\.com\//i,
  /^https?:\/\/g\.co\/kgs\//i,
];

const ENTITY_TYPES = /^(organization|corporation|localbusiness|store|restaurant|professionalservice|medicalbusiness|dentist|legalservice|homeandconstructionbusiness|automotivebusiness|lodgingbusiness|foodestablishment|healthandbeautybusiness|financialservice|realestateagent|travelagency|educationalorganization|ngo|person)$/i;

/** Types that describe a page, a thing or a part of one - never the business itself. */
const NOT_ENTITY = /^(website|webpage|breadcrumblist|listitem|imageobject|postaladdress|article|blogposting|newsarticle|product|offer|faqpage|question|answer|searchaction|event|review|aggregaterating|rating|place|geocoordinates|openinghoursspecification|contactpoint|service|howto|videoobject)$/i;

/**
 * The business itself: a known organisation type, any *Business, or a
 * specific local type schema.org has hundreds of (Plumber, Bakery, ...) -
 * recognised by carrying a business's own details.
 */
function isEntity(types: string[], object: Record<string, unknown>): boolean {
  if (types.some((type) => ENTITY_TYPES.test(type) || /business$/i.test(type))) return true;
  return types.length > 0 && !types.some((type) => NOT_ENTITY.test(type)) && Boolean(object.telephone || object.address || object.logo || object.openingHours || object.openingHoursSpecification);
}

export function isMapsUrl(url: string): boolean {
  return MAPS_PATTERNS.some((pattern) => pattern.test(url.trim()));
}

/** Digits only, so "+44 (0)20 7946 0000" and "tel:+442079460000" can be compared. */
export function phoneDigits(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length >= 6 && digits.length <= 16 ? digits : null;
}

type Json = unknown;

/** Every node of a JSON-LD document, flattening @graph and arrays, depth-capped. */
function walk(node: Json, visit: (object: Record<string, unknown>) => void, depth = 0): void {
  if (depth > 6 || node === null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node.slice(0, 50)) walk(item, visit, depth + 1);
    return;
  }
  const object = node as Record<string, unknown>;
  visit(object);
  for (const value of Object.values(object)) {
    if (value && typeof value === "object") walk(value, visit, depth + 1);
  }
}

function typesOf(object: Record<string, unknown>): string[] {
  const raw = object["@type"];
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return list.filter((value): value is string => typeof value === "string").map((value) => value.replace(/^https?:\/\/schema\.org\//i, "").slice(0, 60));
}

/**
 * Reads the signals from a parsed page. Never throws: a malformed JSON-LD
 * block is skipped, and anything unexpected returns what was read so far.
 */
export function extractAuditSignals($: CheerioAPI): AuditSignals {
  const signals: AuditSignals = {
    schemaTypes: [],
    entityName: null,
    sameAsCount: 0,
    schemaPhone: null,
    schemaAddress: false,
    telLinks: [],
    addressElement: false,
    mapsLink: false,
    viewport: false,
  };
  try {
    const types = new Set<string>();

    $('script[type="application/ld+json"]').each((index, element) => {
      if (index >= 20) return;
      const raw = $(element).text().slice(0, 200_000);
      let parsed: Json;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return;
      }
      walk(parsed, (object) => {
        const own = typesOf(object);
        for (const type of own) if (types.size < 40) types.add(type);
        if (isEntity(own, object)) {
          if (!signals.entityName && typeof object.name === "string" && object.name.trim()) {
            signals.entityName = object.name.trim().slice(0, 120);
          }
          const sameAs = object.sameAs;
          const count = Array.isArray(sameAs) ? sameAs.length : typeof sameAs === "string" ? 1 : 0;
          signals.sameAsCount = Math.max(signals.sameAsCount, count);
          if (Array.isArray(sameAs) && sameAs.some((link) => typeof link === "string" && isMapsUrl(link))) signals.mapsLink = true;
          if (typeof object.hasMap === "string" && isMapsUrl(object.hasMap)) signals.mapsLink = true;
        }
        if (!signals.schemaPhone && typeof object.telephone === "string") signals.schemaPhone = phoneDigits(object.telephone);
        if (object.address && (typeof object.address === "object" || typeof object.address === "string")) signals.schemaAddress = true;
      });
    });

    $("[itemtype]").each((index, element) => {
      if (index >= 40) return;
      const type = ($(element).attr("itemtype") ?? "").replace(/^https?:\/\/schema\.org\//i, "").trim().slice(0, 60);
      if (type && types.size < 40) types.add(type);
      if (/PostalAddress/i.test(type)) signals.addressElement = true;
    });
    signals.schemaTypes = [...types];

    const tel = new Set<string>();
    $('a[href^="tel:"]').each((_, element) => {
      const digits = phoneDigits(($(element).attr("href") ?? "").slice(4));
      if (digits && tel.size < 5) tel.add(digits);
    });
    signals.telLinks = [...tel];

    if ($("address").length > 0) signals.addressElement = true;

    $("a[href], iframe[src]").each((_, element) => {
      if (signals.mapsLink) return;
      const value = $(element).attr("href") ?? $(element).attr("src") ?? "";
      if (isMapsUrl(value)) signals.mapsLink = true;
    });

    signals.share = {
      ogTitle: metaTag($, "og:title", 300),
      ogDescription: metaTag($, "og:description", 500),
      ogImage: metaTag($, "og:image", 1000) ?? metaTag($, "og:image:url", 1000),
      twitterCard: metaTag($, "twitter:card", 40),
      twitterTitle: metaTag($, "twitter:title", 300),
      twitterDescription: metaTag($, "twitter:description", 500),
      twitterImage: metaTag($, "twitter:image", 1000) ?? metaTag($, "twitter:image:src", 1000),
    };

    signals.viewport = /width\s*=\s*device-width/i.test($('meta[name="viewport"]').attr("content") ?? "");
  } catch {
    // What was read so far stands; the audit treats the rest as not seen.
  }
  return signals;
}
