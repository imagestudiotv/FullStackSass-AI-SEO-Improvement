"use client";

import { addArticleGuardWebsite, removeArticleGuardWebsite, setArticleGuardMode, type ArticleGuardControl as Control } from "@/lib/admin/article-guard";

import { WebsiteSwitchControl, type WebsiteSwitchTexts } from "../_ui/website-switch-control";

const TEXTS: WebsiteSwitchTexts = {
  name: "Safer articles",
  off: "Articles are written as before, on every website.",
  confirm: {
    title: "Turn on safer articles for all websites?",
    text: "Every article that starts from now on, for every customer, is written and checked this way. Articles already being written are not affected.",
  },
};
const ACTIONS = { setMode: setArticleGuardMode, add: addArticleGuardWebsite, remove: removeArticleGuardWebsite };

/** Admin -> Content performance: the "Safer articles" setting. */
export function ArticleGuardControl({ initial }: { initial: Control }) {
  return (
    <WebsiteSwitchControl initial={initial} texts={TEXTS} actions={ACTIONS}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-medium">What it does for new articles</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Keeps other sellers&apos; names and prices out.</li>
            <li>Looks up the customer&apos;s own offers and uses them.</li>
            <li>Checks the finished article and shows every open point to the reviewer.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-medium">What it does not do</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>It changes no existing article and no planned topic.</li>
            <li>It approves nothing automatically.</li>
            <li>It leaves the limits on AI spending as they are.</li>
          </ul>
        </div>
      </div>
    </WebsiteSwitchControl>
  );
}
