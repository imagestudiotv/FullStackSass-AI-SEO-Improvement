# Monthly banner and email

Client ticket of 22 December 2026: "Once a month create a similar banner for each
individual website, trying to spend very low 0.01-0.02$ per image, and send an
individual email. This helps keep existing users alive."

Once a month every active website gets a banner made from its own name, colours,
logo and words, and its owner gets an email with it. The banner page in the app
shows this month's banner in two sizes, ready to download, and the earlier months'.

## Switching it on

**Admin -> Monthly banners** (`/admin/monthly-banners`), switch **Monthly banner
and email**. A `platform_controls` row (`monthly_banner`); no row is OFF, so a
deploy makes and sends nothing. The email is a lifecycle email, so it also needs
**Admin -> Emails** on; while that is off, banners are made and the email waits
(see "Make this month's banners now" below).

The same page shows this month in figures, the latest 40 banners (where their
words came from, what happened to the email), a **preview** of any website's
banner as it would be made now (nothing saved), **Send a test to me** (the email
in any of the six languages, to the administrator only, nothing saved), and
**Make this month's banners now** (only while switched on).

## What it costs

Nothing. No model call, no paid picture, no screenshot. The words are the
business's own (below), the picture is drawn on our server with next/og
(Satori + Resvg, bundled with Next, as the article graphic). The homepage and
the logo are read with plain, size- and time-limited requests. `cost_cents` is 0
on every row; there is nothing to add to the spending records. (The ticket
allowed $0.01-0.02 per picture; this spends $0.)

## Which websites

`lib/monthly-banner/rules.ts`, applied in SQL first and to each website again
when its banner is made:

- an active plan: paid, a trial (card or PayPal, or a free plan period given by
  the team), or **Free with a confirmed email address** (any member of the
  owning workspace confirmed). No plan: none;
- a website of its own, not a social page or a share link
  (`lib/opportunities/own-website.ts`);
- **one per website per calendar month (UTC)**: a unique index on
  `(website_id, month)` and an insert that does nothing on conflict. The cron
  and the admin button send the same event id (`monthly-banner:<website>:<month>`),
  so one run makes it; two runs that still meet make one row.
- A website without a usable name or words is skipped for that month (no row,
  the reason in the job's log).

## The words

`lib/monthly-banner/words.ts`. The name is the website's brand name. The headline
and the line come from the first of:

1. **The customer's own banner words** (Article settings -> banners: the header
   headline and line). Theirs, used as written, only shortened to fit. This is
   how a customer chooses the words: the banner page says so and links there.
2. **The homepage, read now**: its main heading (h1), else the part of its
   <title> that is not the name; the line is the first sentence of its meta
   description. If it cannot be read now, the homepage as last crawled.
3. **The website analysis**, only for an English website (the analysis writes
   in English): the first sentence of its description, as the headline.

Words from 2 and 3 are refused when they hold **any figure** (price, percentage,
year, count) or **any claim** (free, discount, guarantee, cheap, best, delivery,
urgency, a holiday...: `claimsNothing`, the article banners' own list in nine
languages), and generic page names ("Home", "Welcome"). A banner is shared all
month: an offer or a number read on the 1st could be over by then, and a
figure RepGet did not check is not repeated. Pictograms are removed (the font
has none). No new words are written for the banner: the analysis's
description is the one it wrote when the website was added.

## The look

`lib/monthly-banner/image.tsx`, 1200 x 675 (LinkedIn, X, Facebook links) and
1080 x 1080 (square posts), drawn each time from the row (no stored picture):
the colour the customer set for their banners, else the website's brand colour,
else the one read from the website (`lib/brand/site-look-store.ts`, kept 30 days
and shared with the article banners), else a neutral slate. Text is black or
white, whichever reads. The logo is the one the article graphic uses (the
customer's upload, else the site's), checked (decodes, at least 16 pixels) and
kept on the row fitted (at most 400 KB), so an earlier month looks the same even
if the website's file moves; without one, the name's first letter in a circle.
The logo is always shown whole (fitted inside its chip, never cropped), and the
chip takes the logo's own shape: wide word marks, tall marks and square ones.
The name stays beside it, since a logo may or may not already spell it.
The font is next/og's Geist, which has every letter of the six languages. It is
drawn with its kerning and ligature tables switched off (`flatFont`): Satori
places a word by its letters' widths one by one but drew it kerned, so words
with many kerned pairs left wider gaps after them. The words are also put on one
line with single plain spaces (`oneLine`: no-break, thin and other spaces, tabs
and line breaks become one space). The font file is traced into the banner
routes in next.config.ts; if it cannot be read, next/og's default font is used.

## The email

Lifecycle kind `monthly_banner` (docs/emails.md), **tips and reports**: it
respects each person's choice in Settings and carries the unsubscribe link. In
the reader's language (six). "A banner for {brand}, for {month}", the picture
(an address signed for that one banner, `lib/monthly-banner/token.ts`, which
shows it and downloads nothing), and one button to the banner page. Once per
website and month (dedupe key `<website>:<month>`). The outcome is kept on the
banner's row. An email skipped because Admin -> Emails was off, or one that
failed, is tried again by "Make this month's banners now" (`owedEmails`, under an
event id of its own: the first one may still be within Inngest's 24-hour
de-duplication).

## The banner page

`/websites/<id>/banners`, where the email leads: this month's banner in both
sizes with **Download**, the earlier months' below (lazy pictures, both sizes to
download), and how to choose the words. Owner side only (members of the owning
workspace); a person invited to the one website sees a note. Not behind a plan:
a website that left its plan keeps the banners it was given. Pictures come from
`/api/monthly-banners/<id>?size=wide|square[&download=1]` (workspace members,
administrators, or the email's token).

## Files

- `drizzle/0143_monthly_banners.sql`, `src/lib/db/monthly-banner-tables.ts`: the
  `website_monthly_banners` table (one row per website and month).
- `src/lib/monthly-banner/`: `rules.ts` (who, which month, sizes), `words.ts`,
  `image.tsx`, `store.ts` (candidates, making, the email), `token.ts`,
  `switch.ts`, `events.ts`, `admin.ts` (the admin page's data and actions).
- `src/inngest/functions/monthly-banner.ts`: `monthly-banner-schedule` (cron
  `0 9 1 * *`, the 1st at 09:00 UTC) and `monthly-banner-make` (one website, two
  at a time, retries 2; the banner and the email are separate steps).
- `src/lib/i18n/monthly-banner.ts`: the email's and the page's words.
- `src/app/(site)/(app)/websites/[websiteId]/banners/page.tsx`,
  `src/app/api/monthly-banners/[bannerId]/route.ts`,
  `src/app/api/monthly-banners/preview/route.ts`,
  `src/app/(site)/admin/monthly-banners/`.
