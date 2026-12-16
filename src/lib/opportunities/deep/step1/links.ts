import * as cheerio from "cheerio";

import type { LinkPlace, PageFacts, PageLink } from "../types";
import { linkId } from "./pages";

/** Which links are worth asking for, and what an error page looks like. Pure. */

/** A link that leads nowhere, as it stands on the pages read. */
export type BrokenLink = {
  /** Where it leads. */
  url: string;
  key: string;
  status: 404 | 410;
  /** The pages that hold it, the most visible place first. */
  holders: { url: string; key: string; path: string; place: LinkPlace; text: string }[];
};

/**
 * Never asked for: addresses that do something when opened (a cart, a
 * logout), that answer with an error to everyone but a browser
 * (Cloudflare's hidden email addresses, account screens), or that a script
 * was meant to fill in.
 */
const LEAVE = /\/(cdn-cgi|wp-admin|wp-json|wp-login\.php|xmlrpc\.php|my-account|mio-account|mi-cuenta|mon-compte|mein-konto|account|admin|login|signin|sign-in|logout|log-out|signout|cart|checkout|basket|carrello|carrito|feed)(\/|$)|[?&](add-to-cart|remove_item|add_to_wishlist|action|logout|_wpnonce|nonce|token|unsubscribe|delete|replytocom)=|\{\{|\$\{|%7B%7B|\/(undefined|null|NaN|\[object)/i;

export const worthAsking = (link: PageLink): boolean => link.internal && link.text.length > 0 && !LEAVE.test(link.url) && link.url.length < 1000;

const PLACE_ORDER: Record<LinkPlace, number> = { menu: 0, body: 1, footer: 2 };

/** Every page that holds a link to this address. On one page the most visible link counts. */
export function holdersOf(id: string, pages: readonly PageFacts[]): BrokenLink["holders"] {
  return pages
    .flatMap((page) => {
      const links = page.links.filter((link) => linkId(link) === id && worthAsking(link)).sort((a, b) => PLACE_ORDER[a.place] - PLACE_ORDER[b.place]);
      return links[0] ? [{ url: page.url, key: page.key, path: page.path, place: links[0].place, text: links[0].text }] : [];
    })
    .sort((a, b) => PLACE_ORDER[a.place] - PLACE_ORDER[b.place]);
}

const ERROR_WORDS = /\b(404|410|not found|page (does ?n.t|cannot|can.t|could ?n.t|no longer)|no longer (exists|available)|non (e stata )?trovat[ao]|non esiste|no (se )?(ha |pudo )?(encontr\w+|existe)|introuvable|n.existe (pas|plus)|nicht (gefunden|vorhanden|verfugbar)|existiert nicht|nu (a fost gasit\w*|exista|am gasit)|negasit\w*|no encontrad[ao]|nothing (was )?found|oops)/;

export type ErrorAnswer = { title: string; words: number; saysError: boolean; scripts: number };

export function readAnswer(html: string): ErrorAnswer {
  const $ = cheerio.load(html);
  const scripts = $("script[src], script[type=module]").length;
  $("script, style, noscript, template, svg").remove();
  const title = $("title").first().text().replace(/\s+/g, " ").trim();
  const main = $("body").clone();
  main.find("header, nav, footer").remove();
  const text = main.text().replace(/\s+/g, " ").trim();
  const plain = `${title} ${$("h1, h2").text()} ${text.slice(0, 1500)}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return { title, words: text ? text.split(" ").length : 0, saysError: ERROR_WORDS.test(plain), scripts };
}

/**
 * Whether a visitor sees an error. Some websites answer 404 and still show
 * the page (an app on a simple host, a badly set plugin): the answer must
 * say so, be empty, or be the page the website shows for an address that
 * cannot exist.
 */
export function showsError(answer: ErrorAnswer, madeUp: ErrorAnswer | null): boolean {
  if (answer.saysError) return true;
  if (answer.words < 10) return answer.scripts === 0;
  return madeUp !== null && madeUp.title !== "" && madeUp.title === answer.title && Math.abs(madeUp.words - answer.words) <= 20;
}
