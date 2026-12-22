"use client";

import { addReuseBannersWebsite, removeReuseBannersWebsite, setReuseBannersMode } from "@/lib/admin/banner-reuse";
import type { SwitchControl } from "@/lib/admin/website-switch";
import type { BannerReuseCounts } from "@/lib/articles/blocks/banner-reuse-store";
import { REUSE_LIMIT, REUSE_MAX_AGE_DAYS } from "@/lib/articles/blocks/banner-reuse";
import { usdText } from "@/lib/spending/usd";

import { WebsiteSwitchControl, type WebsiteSwitchTexts } from "../_ui/website-switch-control";

const TEXTS: WebsiteSwitchTexts = {
  name: "Reuse article banners",
  off: "Every new article gets its own banner words, from one small call, as before.",
  confirm: {
    title: "Reuse article banners on all websites?",
    text: "From now on, a new article can use banner words saved from an earlier article of the same website. Articles already written are not changed.",
  },
};
const ACTIONS = { setMode: setReuseBannersMode, add: addReuseBannersWebsite, remove: removeReuseBannersWebsite };
const articles = (count: number) => `${count.toLocaleString("en-US")} ${count === 1 ? "article" : "articles"}`;

/** Admin -> Spending: the "Reuse article banners" setting, with what it did in the last 30 days. */
export function BannerReuseControl({ initial, counts }: { initial: SwitchControl; counts: BannerReuseCounts | null }) {
  return (
    <WebsiteSwitchControl initial={initial} texts={TEXTS} actions={ACTIONS}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-medium">What it does for new articles</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              When an article&apos;s banner words pass every check, they are saved. The next articles of the same website use them again instead of a new call, when the
              article is in the same language and the banner button opens the same page.
            </li>
            <li>
              Safer articles that promote one of the customer&apos;s offers only use words saved for that same offer. Saved words are checked again against each new article
              and are not used when a check fails.
            </li>
            <li>
              For a little variety, saved words serve at most {REUSE_LIMIT} more articles and for {REUSE_MAX_AGE_DAYS} days. Then the next article gets new words, saved in
              their turn.
            </li>
            <li>Words that failed a check or fell back to the plain wording are never saved. Words are never shared between websites.</li>
            <li>The customer&apos;s own banner texts in Article Settings still come first. The banners&apos; look, logo, picture and button are made for each article as before.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-medium">Last 30 days</h3>
          {counts === null ? (
            <p className="mt-1.5 text-muted-foreground">Not available: the database update for this setting is not applied, or could not be read.</p>
          ) : (
            <dl className="mt-1.5 space-y-1 text-muted-foreground">
              <div className="flex justify-between gap-4">
                <dt>Words written and saved</dt>
                <dd className="shrink-0 tabular-nums text-foreground">{articles(counts.saved)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Saved words used again, no call</dt>
                <dd className="shrink-0 tabular-nums text-foreground">{articles(counts.reused)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Average recorded cost of one banner-words call</dt>
                <dd className="shrink-0 tabular-nums text-foreground">{counts.averageCallUsd === null ? "None recorded" : usdText(counts.averageCallUsd)}</dd>
              </div>
            </dl>
          )}
          <p className="mt-2 text-xs text-muted-foreground">An article that used saved words shows &quot;Banner words: reused, no new call&quot; in its cost.</p>
        </div>
      </div>
    </WebsiteSwitchControl>
  );
}
