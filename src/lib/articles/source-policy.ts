import type { ExcludedSeller, SellerContext } from "./guard-types";

/**
 * Whose page is this, and whose name is this? The one place the safer article
 * writer decides it, for research sources, for the finished text and for its
 * links. Pure: no network, no database, no model.
 *
 * An address belongs to a seller when:
 *  - its host is the seller's host or a subdomain of it ("blog.rival.example"
 *    for "rival.example"). Never by "the last two labels" and never by a part
 *    of the text: "notrival.example" and "rival.example.org" are other sites;
 *  - on a platform many businesses share, only when it is that seller's own
 *    tenant: "rival.platform.example", or "platform.example/rival". Another
 *    tenant, and the platform itself, are nobody's competitor.
 *
 * A name in a text: see sellersNamedIn.
 */

/* ------------------------------- addresses -------------------------------- */

/**
 * The host of an address or of a bare host: lower-case, punycode for an
 * international name, without "www." and without a trailing dot. Null for
 * anything without a website host ("#part", "/page", "mailto:...").
 */
export function hostKey(url: string): string | null {
  const parsed = parse(url);
  return parsed ? parsed.host : null;
}

function parse(url: string): { host: string; path: string } | null {
  const value = url.trim();
  if (!value || /^(?:[#?]|\/(?!\/))/.test(value)) return null;
  const schemed = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (!schemed && /^(?:mailto|tel|sms|data|blob|javascript):/i.test(value)) return null;
  try {
    const address = new URL(schemed ? value : `https://${value.replace(/^\/\//, "")}`);
    const host = address.hostname.toLowerCase().replace(/\.+$/, "").replace(/^www\.(?=[^.]+\.)/, "");
    return host.includes(".") ? { host, path: address.pathname } : null;
  } catch {
    return null;
  }
}

/** Platforms that give each business its own subdomain: the tenant is the label in front. */
const SUBDOMAIN_PLATFORMS: readonly string[] = [
  "myshopify.com", "wixsite.com", "editorx.io", "webflow.io", "wordpress.com", "blogspot.com", "weebly.com", "godaddysites.com",
  "jimdosite.com", "jimdofree.com", "carrd.co", "framer.website", "framer.app", "notion.site", "mybigcommerce.com", "vercel.app",
  "netlify.app", "pages.dev", "web.app", "github.io", "herokuapp.com", "substack.com", "tumblr.com", "business.site", "square.site",
  "company.site", "bigcartel.com", "gumroad.com", "mystrikingly.com", "webnode.page", "site123.me", "yolasite.com", "eatbu.com",
  "wpengine.com", "squarespace.com",
];

/** Platforms that give each business a page: the tenant is in the path. */
const PATH_PLATFORMS: readonly string[] = [
  "facebook.com", "fb.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "linkedin.com", "youtube.com", "pinterest.com",
  "threads.net", "threads.com", "etsy.com", "medium.com", "reddit.com", "linktr.ee", "sites.google.com", "google.com", "airbnb.com",
  "booking.com", "tripadvisor.com", "yelp.com", "trustpilot.com", "aliexpress.com", "alibaba.com", "booksy.com", "treatwell.com",
  "fiverr.com", "upwork.com", "ubereats.com", "doordash.com", "deliveroo.com", "just-eat.com", "glovoapp.com", "wolt.com", "bolt.eu",
  "t.me", "wa.me", "whatsapp.com",
];

/** Marketplaces and platforms with a site per country: amazon.de, ebay.co.uk, olx.ro. */
const COUNTRY_PLATFORMS: readonly string[] = ["amazon", "ebay", "google", "etsy", "booking", "tripadvisor", "airbnb", "yelp", "pinterest", "olx", "treatwell", "blogspot"];
const COUNTRY_ENDING = /^(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/;

/** Words that come before the tenant in a platform's address. */
const PATH_WORDS: ReadonlySet<string> = new Set([
  "shop", "shops", "store", "stores", "str", "company", "biz", "page", "pages", "people", "profile", "view", "hotel", "user", "channel",
  "seller", "sellers", "usr", "review", "reviews", "maps", "place", "restaurant", "restaurants", "site",
]);

type Platform = { root: string; by: "subdomain" | "path" };
type Address = { host: string; platform: Platform | null; tenant: string | null };

function platformOf(host: string): Platform | null {
  const under = (platform: string) => host === platform || host.endsWith(`.${platform}`);
  const subdomain = SUBDOMAIN_PLATFORMS.find(under);
  if (subdomain) return { root: subdomain, by: "subdomain" };
  const path = PATH_PLATFORMS.find(under);
  if (path) return { root: path, by: "path" };
  const labels = host.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    if (COUNTRY_PLATFORMS.includes(labels[i]!) && COUNTRY_ENDING.test(labels.slice(i + 1).join("."))) {
      return { root: labels.slice(i).join("."), by: labels[i] === "blogspot" ? "subdomain" : "path" };
    }
  }
  return null;
}

function addressOf(url: string): Address | null {
  const parsed = parse(url);
  if (!parsed) return null;
  const { host, path } = parsed;
  const platform = platformOf(host);
  if (!platform) return { host, platform, tenant: null };
  const front = host === platform.root ? null : host.slice(0, -(platform.root.length + 1)).split(".").at(-1)!;
  // "rival.etsy.com" is a tenant too; "de.", "m." and "ro-ro." are the platform's own.
  if (front && (platform.by === "subdomain" || !/^(?:m|web|mobile|[a-z]{2}(?:-[a-z]{2})?)$/.test(front))) return { host, platform, tenant: front };
  if (platform.by === "subdomain") return { host, platform, tenant: null };
  for (const segment of path.split("/")) {
    let word = segment;
    try { word = decodeURIComponent(segment); } catch { /* a malformed escape stays as written */ }
    word = word.replace(/^@/, "").replace(/\.(?:html?|php)$/i, "").replace(/[-.]\d{5,}$/, "").toLowerCase();
    if (word.length > 2 && !PATH_WORDS.has(word)) return { host, platform, tenant: word };
  }
  return { host, platform, tenant: null };
}

/** The part of a host that names the business: "rival" of "shop.rival.co.uk" and of "rival.platform.example". */
function brandLabel(address: Address): string {
  if (address.platform) return address.tenant ?? address.platform.root.split(".")[0]!;
  const labels = address.host.split(".").slice(0, -1);
  if (labels.length > 1 && /^(?:co|com|org|net|gov|ac|edu)$/.test(labels.at(-1)!)) labels.pop();
  return labels.at(-1) ?? address.host;
}

/* --------------------------------- words ---------------------------------- */

/** Lower-case without accents: "Brașov" and "brasov", "Müller" and "muller", "Straße" and "strasse" are the same. */
export function foldText(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/ß/g, "ss").replace(/ł/g, "l").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/đ/g, "d").replace(/ı/g, "i");
}

type Word = { raw: string; folded: string; start: number; end: number };

function wordsOf(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((match) => ({
    raw: match[0], folded: foldText(match[0]), start: match.index, end: match.index + match[0].length,
  }));
}

const squash = (text: string) => wordsOf(text).map((word) => word.folded).join("");

/** Small words inside a name, written in different ways: "Smith & Sons", "Smith and Sons". */
const CONNECTORS: ReadonlySet<string> = new Set(["and", "und", "et", "si", "y", "e", "amp"]);
const LEGAL_FORMS: ReadonlySet<string> = new Set([
  "srl", "srls", "sa", "pfa", "spa", "sas", "sarl", "sasu", "eurl", "sl", "slu", "gmbh", "ug", "ag", "kg", "ohg", "ltd", "limited", "llc", "llp", "inc",
  "corp", "plc", "bv", "nv",
]);

/**
 * Words that name a kind of business, not one business, in the languages
 * RepGet writes. Together with the customer's own trade and places they decide
 * when a "name" is only a description ("Best Catering", "Casa de Evenimente").
 */
const GENERIC_WORDS: ReadonlySet<string> = new Set((
  "the a an of for in at by to with your our my best top new good great first home house online web shop shops store stores market company companies business " +
  "group studio studios service services agency center centre event events party guide blog news local expert experts professional quality " +
  "le la les des du de un une pour chez maison boutique magasin entreprise societe agence evenement evenements fete " +
  "el los las del una para casa tienda empresa servicio servicios negocio centro evento eventos fiesta mejor " +
  "il lo gli i di da per negozio azienda servizi servizio centro festa migliore " +
  "der die das ein eine fur mit im am zum zur haus laden geschaft firma dienst verein zentrum veranstaltung veranstaltungen feier beste " +
  "si cu din pe la pentru magazin firma firme servicii serviciu centru eveniment evenimente petrecere petreceri acasa cel mai bun bune restaurant restaurante restaurants hotel cafe bar salon"
).split(" "));

/** The same word in another ending: "platou" and "platouri", "torta" and "torte". Never "catering" and "Caterina". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const stem = short.replace(/[aeiou]$/, "");
  return stem.length >= 4 && long.startsWith(stem) && long.length - stem.length <= 3;
}

/** The words of the customer's own trade and places: naming them says nothing about another business. */
function tradeWords(seller: SellerContext): string[] {
  const text = [seller.industry, ...seller.services, seller.area, seller.country, ...seller.places].filter(Boolean).join(" ");
  return [...new Set(wordsOf(text).map((word) => word.folded).filter((word) => word.length > 2))];
}

function ordinary(word: string, trade: string[]): boolean {
  return word.length < 2 || !/\p{L}/u.test(word) || GENERIC_WORDS.has(word) || CONNECTORS.has(word) || trade.some((known) => sameWord(known, word));
}

/** A business name as words, without its legal form ("S.R.L.", "GmbH") and what follows a "|" or " - ". */
function nameWords(name: string): Word[] {
  const main = name.split(/\s*[|•·]\s*|\s+[-–—]\s+/)[0]!;
  const words = wordsOf(main.replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, "$1"));
  while (words.length > 1 && LEGAL_FORMS.has(words.at(-1)!.folded)) words.pop();
  return words;
}

const nameKey = (name: string) => nameWords(name).map((word) => word.folded).join("");

/* ------------------------------ who is who -------------------------------- */

type Entry = { name: string | null; host: string | null };

/** Whether an address is this seller's: its site, its tenant on a shared platform, or a site named exactly like it. */
function isSellersAddress(entry: Entry, address: Address, trade: string[]): boolean {
  const key = entry.name ? nameKey(entry.name) : "";
  const at = entry.host ? addressOf(entry.host) : null;
  if (at && !at.platform && (address.host === at.host || address.host.endsWith(`.${at.host}`))) return true;
  if (at?.platform) {
    if (at.tenant) {
      if (address.platform?.root === at.platform.root && address.tenant && squash(address.tenant) === squash(at.tenant)) return true;
    } else if (key && key === squash(at.platform.root.split(".")[0]!)) {
      // The competitor IS the platform ("Etsy", etsy.com), not a business on it.
      return address.platform?.root === at.platform.root;
    }
  }
  if (key.length < 4) return false;
  if (address.platform) return address.tenant !== null && squash(address.tenant) === key;
  // Known by name only: a site called exactly like it, unless the name is only a description.
  return !at && key.length >= 6 && squash(brandLabel(address)) === key && !nameWords(entry.name!).every((word) => ordinary(word.folded, trade));
}

/** The competitors the customer asked for in this article, with everything known about them. */
function allowedEntries(seller: SellerContext): Entry[] {
  // Stored as the name, or as the address when no name is known.
  const typed = seller.allowedCompetitors.map((value): Entry => ({ name: value, host: /^\S+\.\S+$/.test(value) ? hostKey(value) : null }));
  return [
    ...typed,
    ...seller.competitors.filter((rival) => typed.some((entry) =>
      (entry.name && rival.name && nameKey(entry.name) === nameKey(rival.name)) || (entry.host && rival.host && hostKey(entry.host) === hostKey(rival.host)))),
  ];
}

/** True for the site of a competitor the customer itself named in this article's instructions. */
export function isAllowedCompetitor(urlOrHost: string, seller: SellerContext): boolean {
  const address = addressOf(urlOrHost);
  if (!address || !seller.allowedCompetitors.length) return false;
  const trade = tradeWords(seller);
  return allowedEntries(seller).some((entry) => isSellersAddress(entry, address, trade));
}

function isOwnAddress(address: Address, seller: SellerContext, trade: string[]): boolean {
  return [...seller.ownHosts.map((host): Entry => ({ name: null, host })), ...seller.ownNames.map((name): Entry => ({ name, host: null }))]
    .some((entry) => (entry.host || address.platform) && isSellersAddress(entry, address, trade));
}

/** Whose address it is. A competitor the customer asked for counts as "other", and so does a platform many sellers share. */
export function hostRole(urlOrHost: string, seller: SellerContext): "own" | "competitor" | "other" {
  const address = addressOf(urlOrHost);
  if (!address) return "other";
  const trade = tradeWords(seller);
  if (isOwnAddress(address, seller, trade)) return "own";
  if (allowedEntries(seller).some((entry) => isSellersAddress(entry, address, trade))) return "other";
  return seller.competitors.some((entry) => isSellersAddress(entry, address, trade)) ? "competitor" : "other";
}

/* ---------------------------- names in a text ----------------------------- */

/** Only a space, a hyphen, "&", an apostrophe or a dot may stand between two words of a name. */
const IN_NAME = /^(?:[\s\-‐‑–'’.&+]|&amp;){1,7}$/;
const startsUpper = (word: string) => /^[\p{Lu}\p{Lt}\p{N}]/u.test(word);
const distinctive = (word: string) => /\p{Ll}\p{Lu}/u.test(word) || (/\p{N}/u.test(word) && /\p{L}/u.test(word));
const GERMAN_NOUN_BEFORE: ReadonlySet<string> = new Set([
  "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines", "kein", "keine", "zum", "zur", "im", "am", "vom", "beim",
  "jede", "jeder", "jedes", "diese", "dieser", "dieses", "ihre", "ihr", "ihren", "ihrer", "unsere", "unser", "viele", "alle", "mehr",
]);

type Found = { from: number; to: number };

/** Every run of the text's words that spells these words, in order. A connector ("and", "&") may be there or not. */
function occurrences(text: string, words: Word[], wanted: string[]): Found[] {
  const found: Found[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i]!.folded !== wanted[0]) continue;
    let at = i, next = 1;
    while (next < wanted.length) {
      const follow = words[at + 1];
      if (!follow || !IN_NAME.test(text.slice(words[at]!.end, follow.start))) break;
      at++;
      if (follow.folded === wanted[next]) next++;
      else if (!CONNECTORS.has(follow.folded)) break;
    }
    if (next === wanted.length) found.push({ from: i, to: at });
  }
  return found;
}

/** The name written apart or together: "RivalPlatters" for "Rival Platters" and the other way round. */
function joinedOccurrences(text: string, words: Word[], joined: string): Found[] {
  if (joined.length < 7) return [];
  const found: Found[] = [];
  for (let i = 0; i < words.length; i++) {
    let spelled = words[i]!.folded, to = i;
    while (spelled.length < joined.length && joined.startsWith(spelled) && to - i < 3) {
      const follow = words[to + 1];
      if (!follow || !IN_NAME.test(text.slice(words[to]!.end, follow.start))) break;
      to++;
      spelled += follow.folded;
    }
    // Written apart it must look like a name: every word with a capital letter.
    if (spelled === joined && (to === i || words.slice(i, to + 1).every((word) => startsUpper(word.raw)))) found.push({ from: i, to });
  }
  return found;
}

/**
 * The other sellers a text names, each once, with the words around the first
 * mention. `text` is plain text (a title, or an article without its tags).
 *
 * What counts, so that the check is strict without false alarms:
 *  - an address of the seller anywhere in the text, always;
 *  - its name as whole words, accents and capitals ignored, without its legal
 *    form. Only the form as stored: an ending attached with a hyphen or an
 *    apostrophe is fine ("Rival-ul", "Rival's"), a changed word is not looked for;
 *  - a name made ONLY of the customer's own trade, its places and generic words
 *    ("Best Catering", "Platouri Festive" for a platters shop) is a description
 *    and is skipped. With one such word in it, another word of the name must
 *    have its capital letter in the text;
 *  - a name of ONE word needs its capital letter, and does not count at the
 *    start of a sentence when the text also uses it as an ordinary word. In
 *    German, where every noun has a capital, it does not count after an article.
 *    A word no language has ("PlatterBox", "Fix24") counts in any form;
 *  - names of one or two letters are skipped, and three letters must be written
 *    exactly as stored;
 *  - a mention inside the customer's own name, or of a competitor the customer
 *    asked for in this article, never counts. Marketplaces and platforms found
 *    during research do not either.
 */
export function sellersNamedIn(text: string, seller: SellerContext, excluded: ExcludedSeller[] = []): { name: string; excerpt: string }[] {
  const words = wordsOf(text);
  if (!words.length) return [];
  const trade = tradeWords(seller);
  const allowed = allowedEntries(seller);
  const lowerCase = new Set(words.filter((word) => word.raw === word.raw.toLowerCase()).map((word) => word.folded));
  const german = /^(?:de$|de-|german|deutsch)/i.test(seller.language?.trim() ?? "");

  // The customer's own name may contain a competitor's ("Bloom Studio" and "Bloom").
  const ownRanges = [...seller.ownNames, ...allowed.flatMap((entry) => entry.name ?? [])].flatMap((name) => {
    const wanted = nameWords(name).map((word) => word.folded).filter((word, index) => index === 0 || !CONNECTORS.has(word));
    return wanted.length ? [...occurrences(text, words, wanted), ...joinedOccurrences(text, words, wanted.join(""))] : [];
  });
  const inOwnName = ({ from, to }: Found) => ownRanges.some((range) => range.from <= from && range.to >= to);

  const addresses = [...text.matchAll(/(?:[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}-]{0,61}[\p{L}\p{N}\p{M}])?\.)+\p{L}{2,24}(?:\/[^\s"'<>)\]]*)?/gu)]
    .flatMap((match) => {
      const address = addressOf(match[0]);
      return address ? [{ address, start: match.index, end: match.index + match[0].length }] : [];
    })
    .filter(({ address }) => !isOwnAddress(address, seller, trade) && !allowed.some((entry) => isSellersAddress(entry, address, trade)));

  /** One word alone: is it the business or just the word? */
  const oneWordCounts = (stored: Word, at: number): boolean => {
    const word = words[at]!;
    if (distinctive(stored.raw)) return true;
    if (stored.folded.length === 3) return word.raw === stored.raw && startsUpper(word.raw);
    if (!startsUpper(word.raw)) return false;
    const before = text.slice(0, word.start).trimEnd();
    if ((!before || /[.!?:;\n>•"“„«(|]$/.test(before)) && lowerCase.has(word.folded)) return false;
    return !(german && at > 0 && GERMAN_NOUN_BEFORE.has(words[at - 1]!.folded));
  };

  const firstMention = (entry: Entry): { start: number; end: number } | null => {
    const written = addresses.find(({ address }) => isSellersAddress(entry, address, trade));
    if (written) return written;
    const at = entry.host ? addressOf(entry.host) : null;
    const label = at && (!at.platform || at.tenant) ? brandLabel(at) : "";
    const forms: Word[][] = [];
    if (entry.name) {
      const name = nameWords(entry.name).filter((word, index) => index === 0 || !CONNECTORS.has(word.folded));
      forms.push(name);
      // A place at the end is often left out: "Rival Catering" for "Rival Catering Cluj".
      const places = wordsOf([seller.area, seller.country].filter(Boolean).join(" ")).map((word) => word.folded);
      const short = [...name];
      while (short.length > 1 && places.includes(short.at(-1)!.folded)) short.pop();
      if (short.length < name.length) forms.push(short);
      // The address proves that the business goes by the shorter name: "Bluebird" of "Bluebird Catering" at bluebird.example.
      const brand = squash(label);
      let spelled = "";
      const lead = name.findIndex((word) => (spelled += word.folded) === brand);
      if (brand.length >= 6 && lead >= 0 && lead + 1 < name.length) forms.push(name.slice(0, lead + 1));
    } else if (label && !label.startsWith("xn--")) {
      // Only an address is known. One short or German word of it proves nothing in a text; the address itself is checked above.
      const name = wordsOf(label.replace(/[-_.]+/g, " "));
      if (name.length > 1 || (name[0]?.folded.length ?? 0) >= 6) forms.push(name);
    }
    for (const form of forms) {
      const wanted = form.map((word) => word.folded);
      if (!wanted.length || wanted.join("").length < 3) continue;
      const proper = form.filter((word) => !ordinary(word.folded, trade));
      if (!proper.length) continue;
      const described = proper.length < form.length;
      const spelledOut = occurrences(text, words, wanted).filter(({ from, to }) => {
        if (form.length === 1) {
          // Taken from an address alone, it must be nothing but a name in this text.
          if (!entry.name && (german || lowerCase.has(wanted[0]!))) return false;
          return oneWordCounts(form[0]!, from);
        }
        // "platouri festive" is a kind of platter; "Platouri Festive" is a business.
        return !described || words.slice(from, to + 1).some((word) => startsUpper(word.raw) && !ordinary(word.folded, trade));
      });
      const hit = [...spelledOut, ...joinedOccurrences(text, words, wanted.join("")).filter(({ from, to }) => form.length > 1 || to > from)]
        .filter((found) => !inOwnName(found))
        .sort((a, b) => a.from - b.from)[0];
      if (hit) return { start: words[hit.from]!.start, end: words[hit.to]!.end };
    }
    return null;
  };

  const ownKeys = new Set(seller.ownNames.map(nameKey));
  const allowedKeys = new Set(allowed.flatMap((entry) => (entry.name ? [nameKey(entry.name)] : [])));
  const candidates: Entry[] = [
    ...seller.competitors,
    ...excluded.filter((found) => {
      const at = addressOf(found.host);
      // A marketplace that came up in a search is not a rival when the text mentions it.
      return !at?.platform || (found.name !== null && nameKey(found.name) !== squash(at.platform.root.split(".")[0]!));
    }),
  ].filter((entry) => {
    const key = entry.name ? nameKey(entry.name) : "";
    if (key && (ownKeys.has(key) || allowedKeys.has(key))) return false;
    const at = entry.host ? addressOf(entry.host) : null;
    return !at || (!isOwnAddress(at, seller, trade) && !allowed.some((known) => isSellersAddress(known, at, trade)));
  });

  const named: { name: string; excerpt: string }[] = [];
  const seen = new Set<string>();
  for (const entry of candidates) {
    const keys = [entry.host ? hostKey(entry.host) : null, entry.name ? nameKey(entry.name) : null].filter((key): key is string => Boolean(key));
    // A platform's host is shared: only the name tells two of its sellers apart.
    const identity = entry.host && platformOf(hostKey(entry.host) ?? "") && keys.length > 1 ? keys.slice(1) : keys;
    if (!keys.length || identity.some((key) => seen.has(key))) continue;
    const mention = firstMention(entry);
    if (!mention) continue;
    identity.forEach((key) => seen.add(key));
    named.push({ name: entry.name?.trim() || entry.host!, excerpt: excerptAround(text, mention.start, mention.end) });
  }
  return named;
}

/** The words around a mention, whole words, at most 200 characters. */
function excerptAround(text: string, start: number, end: number): string {
  const from = start <= 60 ? 0 : text.indexOf(" ", start - 60) + 1;
  const cut = text.lastIndexOf(" ", end + 80);
  const to = end + 80 >= text.length ? text.length : cut > end ? cut : end;
  return text.slice(from > 0 && from <= start ? from : start <= 60 ? 0 : start, to).replace(/\s+/g, " ").trim().slice(0, 200);
}

/* ----------------------------- sales signals ------------------------------ */

const SALES_PATH = /^(?:products?|produs|produse|produkte?|prodott[io]|productos?|produits?|cart|cos|cosul(?:-meu)?|cos-de-cumparaturi|checkout|finalizare(?:-comanda)?|warenkorb|kasse|carrello|cassa|carrito|panier|basket|category|categories|categorie|categorii|categoria|categorias|kategorien?|collections?|colectii|shop|store|magazin|boutique|tienda|negozio|product-category|product-tag|categorie-produs|categoria-producto|pret|preturi|prices|preise|prezzi|precios|tarifs|ofertas?|oferte|offerte|offers|deals)$/;

const CART_WORDS = [
  "add to cart", "add to basket", "add to bag", "buy now", "order now", "adauga in cos", "cumpara acum", "comanda acum", "in den warenkorb", "jetzt kaufen",
  "jetzt bestellen", "ajouter au panier", "acheter maintenant", "commander maintenant", "anadir al carrito", "agregar al carrito", "anadir a la cesta",
  "comprar ahora", "aggiungi al carrello", "acquista ora", "compra ora", "ordina ora",
];
const PRICE = /(?:[€$£]\s?\d|\d[\d.,]*\s?(?:[€$£]|(?:lei|ron|eur|euro|euros|usd|gbp|chf|kr|pln)(?![\p{L}\p{N}])))/giu;
const TERMS = /\b(?:deliver|shipping|order|discount|coupon|voucher|promo|livr|comand|reducer|lieferung|versand|bestell|rabatt|gutschein|livraison|commande|remise|envio|entrega|pedido|descuento|consegna|spedizione|ordin|sconto)/;
/** A number to call: with a country code, or nine digits and more in groups starting with 0. A date ("01.02.2026") has eight. */
const PHONE = /\+\d[\d\s().\-/]{7,}\d|(?:^|[^\d.,])0\d{1,4}(?:[\s.\-/]\d{2,4}){2,4}(?!\d)|(?:^|[^\d.,])0\d{9,10}(?!\d)/g;
const hasPhone = (text: string) => (text.match(PHONE) ?? []).some((number) => number.replace(/\D/g, "").length >= 9);

/** How many prices stand in a text. */
export const countPrices = (text: string): number => (text.match(PRICE) ?? []).length;

/** "Add to cart" in the six languages. */
export function hasCartWords(text: string): boolean {
  const folded = foldText(text).replace(/\s+/g, " ");
  return CART_WORDS.some((words) => folded.includes(words));
}

/** A product, cart, checkout, category or price-list address. */
export function isSalesAddress(url: string): boolean {
  const parsed = parse(url);
  return Boolean(parsed && parsed.path.split("/").some((segment) => SALES_PATH.test(segment.toLowerCase())));
}

/** A search result that is plainly a shop's own page. Used only where no model has sorted the results. */
export function looksLikeSalesResult(result: { url: string; title?: string; description?: string }): boolean {
  const text = `${result.title ?? ""} ${result.description ?? ""}`;
  return isSalesAddress(result.url) || hasCartWords(text) || (countPrices(text) > 0 && TERMS.test(foldText(text)));
}

/** A research claim that passes on another business's offer: its phone, its cart, or a price with its order, delivery or discount terms. */
export function carriesSellersTerms(claim: string, quote: string): boolean {
  return hasPhone(claim) || hasCartWords(claim) || hasCartWords(quote) || (countPrices(claim) > 0 && TERMS.test(foldText(claim)));
}

/** How many different words of the customer's trade (and of `extra`) a text uses. */
export function tradeOverlap(text: string, seller: SellerContext, extra = ""): number {
  const offer = [...new Set(wordsOf([seller.industry, ...seller.services, extra].filter(Boolean).join(" ")).map((word) => word.folded))]
    .filter((word) => word.length > 3 && !GENERIC_WORDS.has(word));
  const used = new Set(wordsOf(text).map((word) => word.folded));
  return offer.filter((word) => used.has(word) || [...used].some((other) => sameWord(word, other))).length;
}
