import type { Locale } from "@/lib/i18n/config";
import { TASKS_COPY } from "@/lib/i18n/tasks";
import type { LaunchStep } from "@/lib/onboarding/launch";
import { LAUNCHED_STEP_ID } from "@/lib/onboarding/progress";

/**
 * The launch checklist's words in the customer's language.
 *
 * getLaunchState (lib/onboarding/launch.ts) is cached per request and has no
 * locale: support code reads the same rows, in English. The screens that show
 * them - /setup and the floating tracker - translate here, from the copy the
 * Tasks page already uses (lib/i18n/tasks.ts), so a step reads the same on
 * all three. Only the words change: ids, ticks, links and icons pass through.
 */
export function localizeLaunchSteps(steps: LaunchStep[], locale: Locale): LaunchStep[] {
  const copy = TASKS_COPY[locale] ?? TASKS_COPY.en;
  return steps.map((step) => {
    if (step.id === LAUNCHED_STEP_ID) {
      return {
        ...step,
        title: copy.launched.title,
        description: step.done ? copy.launched.live : copy.launched.pending,
        ...(step.detail === undefined ? {} : { detail: copy.launched.detail }),
      };
    }
    const row = copy.steps[step.id];
    return row ? { ...step, title: row.title, description: row.help } : step;
  });
}
