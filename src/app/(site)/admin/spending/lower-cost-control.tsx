"use client";

import Link from "next/link";

import { addLowerCostWebsite, removeLowerCostWebsite, setLowerCostMode } from "@/lib/admin/lower-cost";
import type { SwitchControl } from "@/lib/admin/website-switch";
import type { LowerCostEstimate } from "@/lib/articles/article-budget";
import { FREE_WORDS, PAID_RANGE_SHARE } from "@/lib/articles/article-length";
import { usdText } from "@/lib/spending/usd";
import { EDITS_FALLBACK_SHARE, LENGTH_CORRECTION_SHARE, LOWER_COST_PICTURES } from "@/lib/articles/lower-cost-rules";

const words = (value: number) => value.toLocaleString("en-US");
const percent = (share: number) => `${Math.round(share * 100)}%`;

import { WebsiteSwitchControl, type WebsiteSwitchTexts } from "../_ui/website-switch-control";

const TEXTS: WebsiteSwitchTexts = {
  name: "Lower-cost articles",
  off: "Articles are made as before, on every website.",
  confirm: {
    title: "Turn on lower-cost articles for all websites?",
    text: "Every article that starts from now on, for every customer, is made this way. Articles already being written are not affected.",
  },
};
const ACTIONS = { setMode: setLowerCostMode, add: addLowerCostWebsite, remove: removeLowerCostWebsite };

/** Admin -> Spending: the "Lower-cost articles" setting, with what an article is reckoned to cost either way. */
export function LowerCostControl({ initial, estimate }: { initial: SwitchControl; estimate: LowerCostEstimate }) {
  const rows = [
    { plan: "Paid plan", ...estimate.paid },
    { plan: "Free plan", ...estimate.free },
  ];
  return (
    <WebsiteSwitchControl initial={initial} texts={TEXTS} actions={ACTIONS}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-medium">What it does for new articles</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              Research, choosing sources, the outline, the quality checks and the short texts (picture descriptions, banner words, the graphic) use Claude Sonnet 5.5. The
              article text itself stays on Claude Opus 5.5.
            </li>
            <li>
              After the evidence check, Sonnet 5.5 sends only the changes that fix its findings, and RepGet applies them. When a change cannot be applied, or the article
              would lose a heading, link, table or picture, the whole article is corrected on Opus 5.5 as before.{" "}
              <Link href="/admin/content-performance#recorded-usage" className="underline underline-offset-2">
                Content performance
              </Link>{" "}
              shows how often: prompt versions ending in &quot;edits1&quot; and &quot;fallback1&quot;.
            </li>
            <li>
              The writer is held firmly to the word limit: {words(FREE_WORDS.min)}-{words(FREE_WORDS.max)} words on Free, and on a paid plan the website&apos;s own length,{" "}
              {percent(PAID_RANGE_SHARE)} either side. The length correction, on Opus 5.5, runs only for an article still outside it.
            </li>
            <li>Pictures are made in medium quality.</li>
            <li>
              At most {LOWER_COST_PICTURES.paid} pictures on a paid plan and {LOWER_COST_PICTURES.free} on Free, the cover included. A website that asks for fewer keeps fewer.
            </li>
            <li>It changes no existing article. Every check is still made.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-medium">Estimated cost of one article</h3>
          <table className="mt-1.5 w-full text-left">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="pb-1.5 font-medium">
                  <span className="sr-only">Plan</span>
                </th>
                <th scope="col" className="pb-1.5 text-right font-medium">
                  As now
                </th>
                <th scope="col" className="pb-1.5 text-right font-medium">
                  Lower cost
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((row) => (
                <tr key={row.plan} className="border-t">
                  <th scope="row" className="py-1.5 pr-2 font-normal">
                    {row.plan}
                  </th>
                  <td className="py-1.5 text-right">
                    {usdText(row.usualUsd)}
                    <span className="block text-xs text-muted-foreground">{row.pictures.usual} pictures</span>
                  </td>
                  <td className="py-1.5 text-right">
                    {usdText(row.lowerUsd)}
                    <span className="block text-xs text-muted-foreground">{row.pictures.lower} pictures</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Reckoned from the usual size of each step at list prices, with one evidence correction. As now, a Free article also has one length correction. On lower cost,{" "}
            {percent(EDITS_FALLBACK_SHARE)} of corrections are taken to be made again in full and {percent(LENGTH_CORRECTION_SHARE)} of articles to need the length correction:
            guesses until real articles are recorded. The average above is what articles really cost.
          </p>
        </div>
      </div>
    </WebsiteSwitchControl>
  );
}
