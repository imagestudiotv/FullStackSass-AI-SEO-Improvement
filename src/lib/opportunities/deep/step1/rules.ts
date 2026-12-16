import type { DeepNotes, DeepRule, Judge } from "../evidence";
import { brokenLinks, judgeBroken } from "./broken";
import { hiddenPages, judgeHidden } from "./hidden";
import { weakTitles } from "./titles";

/** The rules of step 1: facts in, a finding or null out. No network, no database. */
export const STEP1_RULES: readonly DeepRule[] = [weakTitles, hiddenPages, brokenLinks];

/** So many pages read that the same ones were read again, though a large website is never read whole. */
const MANY_PAGES = 50;

/** Whether enough was read to say a kind's problem is GONE (the monthly re-check). Without an entry: three pages read. */
export const STEP1_JUDGE: Judge = {
  weak_titles: ({ deep }) => deep.pages.length >= 3 && (deep.complete || deep.pages.length >= MANY_PAGES),
  hidden_pages: judgeHidden,
  broken_links: judgeBroken,
};

/** What the AI step must know about a kind: how to check its rows by meaning, and what to write. */
export const STEP1_NOTES: DeepNotes = {
  weak_titles: {
    check: [
      "each row is one page as Google lists it: text = its title, url = its address, detail = its description, note = what was measured.",
      "First ask for every row whether customers look for this page in Google: keep services, offers and places the business serves; leave out pages for legal texts, contact, accounts, partners, tests, old or unfinished pages, single products, people, projects and posts.",
      "title_general (also with _description_same or _no_description): found by counting words, so it may be wrong. Keep it only when a stranger who reads the whole title, the business's name included, cannot tell what exactly is offered there, or a local business does not say where or for whom ('Drone', 'Podcast', 'Reels Edit', 'Wedding Videographer' without a place). Leave it out when the few words are precise for this page ('Dentist Rome', 'Shopify integration'), when they are the name of a product, a person, a place to visit or a project, or when one long word names the service fully and the place does not matter.",
      "title_same, description_same (also with _more: the page named in values shares it): true as measured; keep all pages of such a group or none.",
      "description_none: true as measured; keep it when customers look for the page.",
      "title_home: the homepage is called 'Home'; keep it unless the rest of the title says what the business does.",
    ].join(" "),
    write:
      "how these pages look in Google's results: the title and the short text under it are what people read before they click. Say which pages (name two or three) and what is missing in their titles or descriptions. The fix: a clear title and description of their own for each page, saying what is offered, where and for whom. Never promise a position in Google, and never say that the page cannot be found there.",
  },
  hidden_pages: {
    check:
      "each row is a page of the website that its homepage, menu and footer do not link to: text = its title, detail = its address, values = how many pages were read and which of them link to it; a note with 'articles' says that the menu shown on the blog's articles leads to it, unlike the homepage's. The links were measured; whether it is a PROBLEM is yours to judge. Keep a row only when the page offers something customers would want to find (a service, an offer, a place, a price). Leave out pages that are meant to be reached only from the page that links to them (a step of a form, one project, one product, one person, a part of a larger subject), pages made for an advertisement, a campaign or an email, partner and staff pages, tests, old versions and copies of another page in the list. Look at the menu in the first picture: leave a row out when an entry there clearly leads to the same thing.",
    write:
      "pages that exist but that a visitor who starts on the homepage does not come across, because nothing on it, in its menu or in its footer leads to them. Name them and what the business offers there. Only a part of the website was read: say 'the pages we checked', never that nothing or no page at all links to them, and never that Google does not know them or that they cannot be found. Where the note has 'articles', say that the menu on the blog's articles does lead there. The fix: links to them from the menu, the homepage and the pages about related services.",
  },
  broken_links: {
    write:
      "links and buttons on the website that lead to an error page: text = the link's own words, values.page = the page that holds it, values.target = where it leads. Asked for twice, so it is certain. Name the page and the link's words, and what a visitor wanted to reach there. The fix: each link leads to the right page again. Say nothing about how long it has been so, and do not say that the page itself is broken: its links are.",
  },
};
