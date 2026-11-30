import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import type { LaunchStep, LaunchStepId } from "@/lib/onboarding/launch";

import { localizeLaunchSteps } from "./launch-copy";

/**
 * /setup and the floating tracker showed the checklist in English whatever
 * the account's language (live test 2026-11-29): getLaunchState is English
 * for support, and nothing translated it on the way to the screen.
 */

const IDS: LaunchStepId[] = [
  "profile",
  "site",
  "search-console",
  "audit",
  "articles",
  "preferences",
  "backlinks",
  "prompts",
  "launched",
];

const steps = (live: boolean): LaunchStep[] =>
  IDS.map((id) => ({
    id,
    title: `english ${id}`,
    description: `english ${id} description`,
    done: id === "launched" ? live : true,
    optional: id === "search-console",
    href: `/${id}`,
    icon: "site",
    ...(id === "launched" ? { detail: "english detail" } : {}),
  }));

describe("localizeLaunchSteps", () => {
  it.each(LOCALES)("gives every step a %s title and description", (locale) => {
    for (const live of [true, false]) {
      const out = localizeLaunchSteps(steps(live), locale);
      expect(out.map((s) => s.id)).toEqual(IDS);
      for (const step of out) {
        expect(step.title.trim()).not.toBe("");
        expect(step.title).not.toMatch(/^english /);
        expect(step.description.trim()).not.toBe("");
        expect(step.description).not.toMatch(/^english /);
      }
      const launched = out.find((s) => s.id === "launched")!;
      expect(launched.detail?.trim()).toBeTruthy();
      expect(launched.detail).not.toBe("english detail");
    }
  });

  it("reads Spanish on a Spanish account, not English", () => {
    const en = localizeLaunchSteps(steps(false), "en");
    const es = localizeLaunchSteps(steps(false), "es");
    IDS.forEach((_, i) => expect(es[i].title).not.toBe(en[i].title));
    expect(es.find((s) => s.id === "launched")!.title).toBe("En marcha");
  });

  it("keeps ticks, links and icons, and the launched row's before/after wording", () => {
    const before = localizeLaunchSteps(steps(false), "de");
    const after = localizeLaunchSteps(steps(true), "de");
    expect(before.map(({ done, href, optional, icon }) => ({ done, href, optional, icon }))).toEqual(
      steps(false).map(({ done, href, optional, icon }) => ({ done, href, optional, icon })),
    );
    expect(before.at(-1)!.description).not.toBe(after.at(-1)!.description);
  });
});
