"use client";

import { addBatchArticlesWebsite, removeBatchArticlesWebsite, setBatchArticlesMode } from "@/lib/admin/batch-articles";
import type { SwitchControl } from "@/lib/admin/website-switch";
import { BATCH_CALL_MAX_WAIT_MS, BATCH_FALLBACK_SHARE, BATCH_RUN_MAX_WAIT_MS } from "@/lib/ai/batch-rules";
import type { LowerCostEstimate } from "@/lib/articles/article-budget";
import { usdText } from "@/lib/spending/usd";

import { WebsiteSwitchControl, type WebsiteSwitchTexts } from "../_ui/website-switch-control";

const hours = (ms: number) => `${ms / (60 * 60 * 1000)} hours`;
const percent = (share: number) => `${Math.round(share * 100)}%`;

const TEXTS: WebsiteSwitchTexts = {
  name: "Half-price daily articles",
  off: "Every article is sent to Claude at the normal price and finishes in minutes.",
  confirm: {
    title: "Turn on half-price daily articles for all websites?",
    text: "Every scheduled article that starts from now on, after a website's first, is sent at half price and can take a few hours. Articles already being written are not affected.",
  },
};
const ACTIONS = { setMode: setBatchArticlesMode, add: addBatchArticlesWebsite, remove: removeBatchArticlesWebsite };

/** Admin -> Spending: the "Half-price daily articles" setting, with what an article is reckoned to cost. */
export function BatchArticlesControl({ initial, estimate }: { initial: SwitchControl; estimate: LowerCostEstimate }) {
  const rows = [
    { plan: "Paid plan", ...estimate.paid },
    { plan: "Free plan", ...estimate.free },
  ];
  return (
    <WebsiteSwitchControl initial={initial} texts={TEXTS} actions={ACTIONS}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-medium">What it does</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              The articles RepGet writes by itself on its schedule, after a website&apos;s first, are sent to Claude at half price. They can take a few hours to finish.
            </li>
            <li>
              Half price for research, choosing sources, the outline, the article text, the evidence checks and the corrections. The short steps are sent as before.
            </li>
            <li>
              A website&apos;s first article, and anything a person starts (Write now, Write anyway, Try again, a rewrite, an administrator&apos;s action), stay fast at the
              normal price.
            </li>
            <li>
              A step still waiting after {hours(BATCH_CALL_MAX_WAIT_MS)}, or one Claude could not finish, is sent again at the normal price. After{" "}
              {hours(BATCH_RUN_MAX_WAIT_MS)} the whole article goes on at the normal price.
            </li>
          </ul>
          <h3 className="mt-3 font-medium">What it does not do</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>No change to the models, the prompts, the checks or the pictures.</li>
            <li>The other services cost the same. It changes no existing article.</li>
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
                <th scope="col" className="pb-1.5 text-right font-medium">
                  Lower cost + half price
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((row) => (
                <tr key={row.plan} className="border-t">
                  <th scope="row" className="py-1.5 pr-2 font-normal">
                    {row.plan}
                  </th>
                  <td className="py-1.5 text-right">{usdText(row.usualUsd)}</td>
                  <td className="py-1.5 text-right">{usdText(row.lowerUsd)}</td>
                  <td className="py-1.5 text-right">{usdText(row.batchedUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Reckoned as the lower-cost estimate above, with the half-price steps at half their price and {percent(BATCH_FALLBACK_SHARE)} of them taken to be sent again at the
            normal price: a guess until real articles are recorded. A first article, and one a person starts, cost the &quot;Lower cost&quot; figure.
          </p>
        </div>
      </div>
    </WebsiteSwitchControl>
  );
}
