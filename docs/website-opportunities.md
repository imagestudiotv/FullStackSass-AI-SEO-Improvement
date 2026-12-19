# Website opportunities

RepGet looks at a customer's website, finds what is missing or weak, shows it
with a picture and emails the owner about it (code: `src/lib/opportunities`,
admin: Admin -> Website opportunities, customer: the website's Improvements
page).

## Only real websites

A social profile, a share link or a page on somebody else's platform
(`vm.tiktok.com`, `linktr.ee`, `bit.ly`, an Etsy shop) is not a website: nothing
can be added to it, so nothing is spent on it.

- The rule is `isScannableWebsite` in `own-website.ts`, with the same rule for
  queries (`ownWebsiteSql`); `own-website.test.ts` keeps both in step. It joins
  the list used when a website is added (`lib/websites/platform-domains.ts`)
  and the Network's list of platforms (`lib/club/handles.ts`). Sites people own
  on a host stay allowed (`sites.google.com`, `name.myshopify.com`).
- It holds in the daily selection, `eligibility`, the monthly second look, the
  weekly emails, the customer's page and `scanWebsite` itself. There it stops
  before anything is loaded or paid for, whoever asked (tests too), and the run
  is recorded as "Not a website - skipped" with a cost of 0.
- Findings made before this rule are kept, because they cost money, but left
  out of the Admin list, which says how many there are and on which addresses.
- Adding such an address is refused in the visitor's language
  (`lib/i18n/own-website.ts`; the homepage field has its own sentence).
