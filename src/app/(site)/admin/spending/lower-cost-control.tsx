"use client";

import { addLowerCostWebsite, removeLowerCostWebsite, setLowerCostMode } from "@/lib/admin/lower-cost";
import type { SwitchControl } from "@/lib/admin/website-switch";
import type { LowerCostEstimate } from "@/lib/articles/article-budget";
import { usdText } from "@/lib/spending/usd";
import { LOWER_COST_PICTURES } from "@/lib/articles/lower-cost-rules";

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
            <li>Research, choosing sources and the quality checks use Claude Sonnet 5.5. The outline, the writing and every correction stay on Claude Opus 5.5.</li>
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
            Reckoned from the usual size of each step at list prices, with one correction, and on Free one more for the length. The average above is what articles really cost.
          </p>
        </div>
      </div>
    </WebsiteSwitchControl>
  );
}
