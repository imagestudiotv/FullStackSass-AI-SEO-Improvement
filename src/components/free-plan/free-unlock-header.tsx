import type { Locale } from "@/lib/i18n/config";
import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { FREE_FLOW_MAX_ARTICLES } from "@/lib/plans/free-flow";
import { lockedTopicCount, readFreeFlow } from "@/lib/plans/free-flow-server";

import { UnlockHeaderButton } from "./unlock-dialog";

/**
 * "Unlock the full power" in the app's top bar (Daniel's design, 12 Dec
 * 2026), for an owner on a Free website while the "Free 3-article flow"
 * switch is on. Nothing for any other website, and never breaks the shell:
 * a failed read leaves it out.
 */
export async function FreeUnlockHeader({ websiteId, locale }: { websiteId: string; locale: Locale }) {
  let locked: number;
  try {
    const flow = await readFreeFlow(websiteId);
    if (!flow) return null;
    locked = await lockedTopicCount(websiteId, flow.state.written);
  } catch (error) {
    console.error("[free-flow] header read failed", { websiteId, error });
    return null;
  }
  return <UnlockHeaderButton copy={DEC12_S2_COPY[locale].dialog} websiteId={websiteId} slots={FREE_FLOW_MAX_ARTICLES} lockedCount={locked} locale={locale} />;
}
