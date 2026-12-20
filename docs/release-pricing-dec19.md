# Release: Starter, the new pricing pages, Free closed (ticket of 19 December 2026)

Everything here is for the owner, in order. No step was run while building: nothing was created at Stripe or PayPal, and no production data was read or changed.

**No migration.** This change only adds rows to `plans` (Starter, monthly and yearly) and their prices.

## What changes, and what does not

| | |
|---|---|
| New customers | Choose Starter EUR 49 (list 82), Grow EUR 89 (149), Scale EUR 209 (349) or Grow + Visibility EUR 129 (299). Yearly is 10 months: EUR 490, 890, 2,090. Three free days on Starter, Grow and Scale, none on Grow + Visibility |
| Existing subscribers | Keep their price, limits, websites and renewal date. No row they are on is repriced |
| Existing Free accounts | Keep Free as it is, with the same cost limits (USD 3 a month per Free website, USD 25 a day for all) |
| New accounts | Cannot start Free. The code refuses it (`FREE_PLAN_CLOSED` in `src/lib/plans/free-plan.ts`), so no setting has to be changed |

The order matters in one place: **the code goes live before Starter goes on sale.** The code that is live today knows no Starter coupon, so it would sell Starter at EUR 82. The new code without Starter's rows only leaves the Starter card out.

## Before the day

Work in a terminal in the folder of the merged branch, with `DIRECT_URL` set to the production database and the live Stripe and PayPal keys in the environment. Every script prints the database it writes to: read that line each time.

1. **Backup** of the production database.
2. `npm run db:seed -- --dry-run`
   - Expect two new rows, "Starter" monthly (8200) and yearly (82000): 8 articles, 30 social posts, 100 search terms, 1 website, 100 credits.
   - Expect **no change** on any other row. If a Grow, Scale or Grow + Visibility row would change, stop: the database differs from the catalog, and subscribers on that row would get the new numbers.
3. `npm run db:seed`
   - Writes the two rows, **not on sale**. The site does not change.
   - Run `npm run db:seed -- --dry-run` again: it must report nothing to change.

## Stripe

4. `npm run stripe:setup -- --live --dry-run`
   - Expect to be created: product Starter; prices EUR 82.00 a month and EUR 820.00 a year; coupons `LP40_STARTER_M` (EUR 33 off), `LP40_STARTER_Y` (EUR 330 off) and `WINBACK20_STARTER` (20%, first payment only).
   - Expect "exists" for everything of Grow, Scale and Grow + Visibility. Anything else, stop.
5. `npm run stripe:setup -- --live`
   - Check in the Stripe Dashboard, Product catalog: Starter has exactly these two prices, in EUR. Coupons: both `LP40_STARTER_...` say "forever" and apply to Starter only.
6. In the Stripe Dashboard: **Settings -> Billing -> Customer portal -> Subscriptions**
   - "Customers can switch plans" is on.
   - Add the product **Starter** with **both** prices. Without this nobody can change to or from Starter by card.
   - **Never add Grow + Visibility** here: the portal would sell it at EUR 299.
   - Leave the proration setting as it is. It decides what an upgrade charges and what a downgrade credits, for all plans.
   - Save.
7. `npm run stripe:setup -- --live --dry-run` once more
   - The last part, "Default Customer portal", must say "listed" for Starter, Grow and Scale, monthly and yearly. Nothing may be "created" now.

## PayPal

8. `PAYPAL_ENV=live npm run paypal:setup -- --live --dry-run`
   - Expect a product and plans for Starter only (the plan and its 3-day trial plan, monthly and yearly).
9. `PAYPAL_ENV=live npm run paypal:setup -- --live`
   - The table at the end has ids for Starter monthly and yearly.
   - If PayPal is not done, Starter is sold by card only. Nothing else breaks.

## Going live

10. `npm run plans:activate` (a dry run)
    - It must not refuse. Plans "leaving sale" must be none. It may list old subscriptions on plans no longer sold; they are not new and not touched.
11. **Merge** and wait until Vercel shows the production deployment as ready. From now Free is closed for new accounts and the new pages are live, without the Starter card.
12. At once: `npm run plans:activate -- --apply`
    - The table "On sale now" lists Starter, Grow, Scale (and Launch, which no page shows), monthly and yearly, and Grow + Visibility.
13. **Redeploy** the production deployment in Vercel (Deployments -> ... -> Redeploy). `/pricing` shows Starter immediately; the homepage and the AI Blog Writer page keep a copy for up to an hour, and a redeploy renews it.

`REPGET_OFFER_ENABLED=1` must stay set: it is what makes the prices EUR 49, 89 and 209 instead of 82, 149 and 349, on the page and at checkout alike.

## Check after it

Without paying anything:

- [ ] `/pricing` and the homepage: Starter 49 (82 struck), Grow 89 (149), Scale 209 (349); the switch to yearly shows "10 months" prices with the yearly total; "Compare monthly plans" opens; "Choose Starter" opens its window.
- [ ] The same in one other language, for example `/de/pricing`, and on a phone.
- [ ] With a new test account: add a website. The plan step shows Starter, Grow and Scale and **no Free plan**.
- [ ] Press Starter, by card: Stripe's page says 3 days free, then EUR 82.00 with the line "REPGET (40% off)" -33.00, so **EUR 49.00 a month**. Close the page without paying. The same for yearly: EUR 490.00.
- [ ] The same with PayPal: EUR 49.00 a month after the free days. Cancel there.
- [ ] Press Grow: still EUR 89.00. Nothing else may have changed.
- [ ] An existing Free account: its plan line, articles and dashboard are as before.
- [ ] An existing subscriber in Billing: the same plan and price as yesterday.

With a real payment (optional, recommended once): start Starter with a real card on a test account, then in Billing change to Grow, then back. Stripe's confirmation page must show EUR 89.00 and then EUR 49.00 as the new price. Cancel and refund at the end.

## What customers see

- **A website added by someone without a plan.** RepGet reads the website and shows the plan step. Nothing is written until a plan (with its 3 free days) is started. Billing shows the same plans. This is also true for a second website of an existing Free account: the one on Free stays, the new one needs a plan.
- **Someone in the middle of signing up at the release.** If Free had not started yet for them, they see the paid plans and the sentence "The Free plan is closed for new accounts". If it had, they keep it.
- **An existing Free account whose Free website was deleted** may use Free again for a new website: it is one of the existing accounts.
- **Old links to Free** (emails, bookmarks) open the paid plans.

## Going back

Starter off sale, everything else stays. The next visitor does not see it; its subscribers keep it:

```sql
update plans set is_active = false, updated_at = now()
where tier = 'starter' and catalog_version = 2;
```

Then redeploy (the homepage keeps a copy for up to an hour).

The whole release: run the SQL above **first**, then in Vercel promote the previous production deployment, then revert the merge in git. In that order, because the old code would sell Starter at EUR 82. After it:

- Free is open again for new accounts (its launch limit in Admin -> Free plan is untouched).
- Anyone who bought Starter in between still has the plan and pays EUR 49, and gets its 8 articles. But the old code writes them one a day instead of spread over the month, and does not hold back the parts Starter leaves out. Move them to Grow by hand, or bring the release back soon.
- Leave the Stripe products, prices and coupons. They cost nothing and are needed again. Never delete a coupon or price somebody is paying with.

`db:seed`, `stripe:setup` and `paypal:setup` can be run again at any time: they create what is missing and leave the rest.
