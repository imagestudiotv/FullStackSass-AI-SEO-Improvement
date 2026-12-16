import { freeLeftToday, freePerDayFor } from "@/lib/chat/quota";
import { listThreads } from "@/lib/chat/store";
import { readCreditSettings } from "@/lib/credits/prices";
import { CHAT_COPY } from "@/lib/i18n/chat";
import type { Locale } from "@/lib/i18n/config";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { inFreeFlow } from "@/lib/plans/free-flow-server";

import { ChatPanel } from "./chat-panel";

/**
 * Growth Copilot, the AI chat: at the top of Home (client, 2026-11-24) and on its own page (2026-11-02).
 * What the panel needs to start: today's free messages left in the paying
 * workspace, the prices its cards show, and this person's earlier chats.
 */
export async function Assistant({
  websiteId,
  ownerOrgId,
  userId,
  canUse,
  locale,
  creditsCount,
  standalone = false,
}: {
  /** The whole page: the title is the page's heading and the conversation gets the height. */
  standalone?: boolean;
  websiteId: string;
  ownerOrgId: string;
  userId: string;
  /** Owners and editors; a viewer cannot spend the owner's credits. */
  canUse: boolean;
  locale: Locale;
  /** "{count} credit|{count} credits" */
  creditsCount: string;
}) {
  const [freeLeft, freePerDay, settings, threads, freeFlow] = await Promise.all([
    freeLeftToday(ownerOrgId),
    // 3 a day on the Free plan, 5 on a paid one (lib/chat/quota.ts).
    freePerDayFor(ownerOrgId),
    readCreditSettings(),
    canUse ? listThreads(websiteId, userId) : Promise.resolve([]),
    // The Free 3-article flow: the website's articles are three in all, not a month's.
    inFreeFlow(websiteId),
  ]);
  return (
    <ChatPanel
      websiteId={websiteId}
      canUse={canUse}
      locale={locale}
      t={freeFlow ? { ...CHAT_COPY[locale], priceArticle: DEC16_FREE_FLOW[locale].chatArticle } : CHAT_COPY[locale]}
      creditsCount={creditsCount}
      freePerDay={freePerDay}
      initialFreeLeft={freeLeft}
      prices={{
        chat_message: settings.prices.chat_message ?? 0,
        audit_rerun: settings.prices.audit_rerun ?? 0,
        video_post: settings.prices.video_post ?? 0,
        video_ideas: settings.prices.video_ideas ?? 0,
      }}
      initialThreads={threads}
      standalone={standalone}
    />
  );
}
