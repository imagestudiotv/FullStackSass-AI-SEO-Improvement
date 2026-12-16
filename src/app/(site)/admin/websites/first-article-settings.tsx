"use client";

import { Rocket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setFirstArticleSetting } from "@/lib/admin/first-article-settings";
import type { FirstArticleSetting, FirstArticleSettingsState } from "@/lib/onboarding/first-article-settings";

const ROWS: { setting: FirstArticleSetting; label: string; help: string }[] = [
  {
    setting: "auto_free",
    label: "Start Free automatically",
    help: "A new website nobody chose a plan for starts the Free plan when its analysis finishes, so its content plan and first article follow without a click. Never over a plan, a trial or a checkout under way; the Free cap and one-per-workspace rules still apply. The plan step still offers the paid plans.",
  },
  {
    setting: "auto_release",
    label: "Approve first articles automatically",
    help: "Off: every article waits for a person, and the team is emailed as soon as one is written. On: a new customer's first article that no automatic check flagged (sources, format) is approved by RepGet and goes out without anyone reading it.",
  },
];

/**
 * "First article in minutes" (2026-12-02): the two switches of
 * lib/onboarding/first-article-settings.ts. Each saves at once.
 */
export function FirstArticleSettings({ state }: { state: FirstArticleSettingsState }) {
  const router = useRouter();
  const baseId = useId();
  const [pending, start] = useTransition();

  function change(setting: FirstArticleSetting, on: boolean) {
    start(async () => {
      const result = await setFirstArticleSetting(setting, on).catch(() => null);
      if (!result?.ok) {
        toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
        return;
      }
      toast.success(on ? "Switched on" : "Switched off");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby={`${baseId}-title`} className="rounded-xl border bg-card p-4 text-sm">
      <h2 id={`${baseId}-title`} className="flex items-center gap-2 font-semibold">
        <Rocket className="size-4 text-muted-foreground" aria-hidden="true" />
        First article
      </h2>
      <ul className="mt-3 space-y-3">
        {ROWS.map((row) => {
          const id = `${baseId}-${row.setting}`;
          const current = state[row.setting];
          return (
            <li key={row.setting} className="flex items-start gap-3">
              <Switch
                aria-labelledby={id}
                checked={current.on}
                disabled={pending}
                onCheckedChange={(on) => change(row.setting, on)}
                className="mt-0.5 shrink-0"
              />
              <div className="min-w-0">
                <p id={id} className="font-medium">
                  {row.label}: {current.on ? "on" : "off"}
                  {current.saved ? null : <span className="font-normal text-muted-foreground"> (default)</span>}
                </p>
                <p className="text-xs text-muted-foreground">{row.help}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
