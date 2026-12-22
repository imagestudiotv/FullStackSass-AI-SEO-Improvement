# Article banners

Every new article gets two small promo boxes for the business: a header banner after the intro and a footer banner after the FAQ. They are on by default and can be changed in the website's Article Settings (migration 0106). The code is in `src/lib/articles/blocks/`:

| File | What it does |
| --- | --- |
| `banner-context.ts` | Builds both banners for one article in the generation job's `write-banners` step. It reads the website, its colours and logo, writes or reuses the words, and finds the footer's extras. |
| `banner-text.ts` | The words: ONE small model call per article (`banner_text`, the quick-task settings), checked field by field (`checkedBannerText`: no link, no number or promise the business did not state). |
| `banner-guard.ts`, `own-words.ts` | Guarded ("Safer") articles: the words are about the customer's own verified offer and are checked against that offer and the business's statements. A refused text is replaced by a line built from the offer, or by the neutral wording. |
| `banner-html.ts` | The HTML. The customer's own texts from Article Settings come first, then the words written for the article, then the plain localized fallbacks. |
| `banner-reuse.ts`, `banner-reuse-store.ts` | "Reuse article banners" (below). |

A failure never fails the article. The banners then use their plain words, or the article goes out without them.

## Cost

The words cost one small model call per article (`usage_events` purpose `article_banner_text`). The graphic's plan is a separate call (`article_visual_blocks`). The article's cost panel (Admin > Articles > an article, and the Network review page) shows both under "HTML banners and graphics", split into **Banner words** and **Graphics**. Every figure there is a recorded cost.

## Reuse article banners (Daniel, 22 Dec 2026)

> "the banners we create for articles, if they are looking great for second, third and following articles, to not generate again but to save them and use them for future posts too ... if the banner is the same why should we recreate it and spend."

**Switch:** Admin > Spending > **Reuse article banners**: Off, Chosen websites or All websites (`platform_controls` rows `reuse_banners:all`, `reuse_banners:chosen`, `reuse_banners:site:<id>`; `lib/articles/website-switch.ts`). There is no row after a deploy, so it is **Off**. While it is off, nothing is read from or written to the saved words, and banners are made exactly as before. Each change is audited like the other website switches.

**What is saved** (`article_banner_words`, migration 0142, one row per article): only words the model wrote for an article where **all six texts** (header line, footer headline, footer line, button, label, tagline) came back and each passed every check. Nothing is saved when a text was refused (the plain wording would show), when the model gave nothing, or, in a guarded article, when the offer check replaced any text with a line from the offer or the neutral wording.

**When saved words are used instead of a model call.** All of these must hold:

- the **same website** (never across websites);
- the **same article language** ("ro", "ro-RO" and "Romanian" count as one; no language counts as English);
- the banner button opens the **same address** (`bannerTarget`: the button address bannerContents uses, which is the customer's own address from Article Settings, else the offer's page in a guarded article, else the home page; compared without `#...` and without a trailing `/`);
- the **same offer**: an ordinary article only uses ordinary articles' words. A guarded article only uses words saved for the same offer (same name, price and page), or, with no offer, words saved by a guarded article with no offer;
- every saved text **passes this article's checks again** (`bannerWordsPass`), against what the business says now and this article's title and keyword. For example, a year that the earlier article's title allowed is refused for an article whose title does not have it. If any text fails, new words are written.

**Variety rule:** a saved set serves at most **5 more articles** (`REUSE_LIMIT`) and only for **90 days** (`REUSE_MAX_AGE_DAYS`). After that the next article gets new words from one model call, and those are saved in their turn. So one paid call serves up to six articles, and readers see the words change from time to time. When several sets are usable, the least used goes first, then the newest. The count of uses is taken inside a transaction that locks the set, so two articles written at the same time cannot both take its last use. A second try of the same article finds its own row again and does not count twice.

**What does not change:** the customer's own texts in Article Settings still come first. The look, logo, picture, telephone strip and button are made for every article as before. Only the words are shared.

**Cost record:** an article that used saved words makes no `banner_text` call, so no cost is recorded for its words. Its cost panel shows **Banner words $0.00, "reused, no new call"**. "Reused" is read from the article's own `article_banner_words` row (`reused_from` set), not guessed. The Spending section shows, for the last 30 days, how many articles saved words, how many used saved words, and the recorded average cost of one banner-words call.

**Release:** apply migration 0142 before turning the switch on. Code without the migration still works: every read or write of the saved words is caught and logged, and banners are made as before. Turn it on for one or two chosen websites first and check their next articles' banners and cost panels.
