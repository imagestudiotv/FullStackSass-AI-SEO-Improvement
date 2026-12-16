import { CalendarClock, FileText, Lock } from "lucide-react";
import Link from "next/link";

import type { Locale } from "@/lib/i18n/config";
import { DEC12_S2_COPY, type Dec12S2Copy } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { format } from "@/lib/i18n/format";
import { lockedSince } from "@/lib/plans/free-flow";
import { nextLockedTopic, readFreeFlow } from "@/lib/plans/free-flow-server";

import { UpgradeLink } from "./upgrade-link";

export type FreeFlowNoticeState =
  /** A written article is not live yet: publish it (or paste its link). */
  | { kind: "waiting"; title: string; articleId: string; /** The last free one: no "next free article" is promised. */ last?: boolean }
  /** The last one went live today: the next is written tomorrow. */
  | { kind: "tomorrow"; title: string }
  /** The free articles are written: the planned topic of the day is locked (another one each day). */
  | { kind: "locked"; title: string };

/**
 * The dashboard's line for a Free website in the "Free 3-article flow"
 * (Daniel, 12 Dec 2026): the article waiting to be published, the next one
 * coming tomorrow, or - with the free articles written - "Tomorrow's
 * article: <title>", unlock to publish.
 */
export function FreeFlowNoticeView({ state, websiteId, copy }: { state: FreeFlowNoticeState; websiteId: string; copy: Dec12S2Copy["notice"] }) {
  const Icon = state.kind === "waiting" ? FileText : state.kind === "tomorrow" ? CalendarClock : Lock;
  const title = state.kind === "waiting" ? copy.waitingTitle : state.kind === "tomorrow" ? copy.tomorrowTitle : format(copy.lockedTitle, { title: state.title });
  const body = state.kind === "waiting" ? format(copy.waitingBody, { title: state.title }) : state.kind === "tomorrow" ? format(copy.tomorrowBody, { title: state.title }) : copy.lockedBody;
  const button = "inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm" data-free-flow={state.kind}>
      <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{body}</p>
      </div>
      {state.kind === "waiting" ? (
        <Link href={`/websites/${websiteId}/articles/${state.articleId}#live-link-heading`} className={button}>
          {copy.waitingCta}
        </Link>
      ) : state.kind === "locked" ? (
        <UpgradeLink href={`/billing?site=${encodeURIComponent(websiteId)}#plan`} source="dashboard:free-flow" className={button}>
          {copy.lockedCta}
        </UpgradeLink>
      ) : null}
    </div>
  );
}

/** What the notice says for a website, or null: not in the flow, nothing to say, or a failed read. */
export async function freeFlowNoticeState(websiteId: string, now: Date = new Date()): Promise<FreeFlowNoticeState | null> {
  const flow = await readFreeFlow(websiteId, now);
  if (!flow) return null;
  const { state } = flow;
  // Still being written, or still with the RepGet team: nothing to publish yet, so nothing to say.
  if (state.kind === "waiting") return state.article ? { kind: "waiting", title: state.article.title, articleId: state.article.id } : null;
  if (state.kind === "tomorrow") return { kind: "tomorrow", title: state.article.title };
  if (state.kind !== "used_up") return null;
  if (state.waiting) return { kind: "waiting", title: state.waiting.title, articleId: state.waiting.id, last: true };
  if (state.inProgress > 0) return null;
  const topic = await nextLockedTopic(websiteId, state.written, lockedSince(state, flow.articles, flow.startedAt), now);
  return topic ? { kind: "locked", title: topic.title } : null;
}

/** The dashboard's entry: renders nothing for any other website, and never breaks the page. */
export async function FreeFlowNotice({ websiteId, locale }: { websiteId: string; locale: Locale }) {
  let state: FreeFlowNoticeState | null;
  try {
    state = await freeFlowNoticeState(websiteId);
  } catch (error) {
    console.error("[free-flow] dashboard notice read failed", { websiteId, error });
    return null;
  }
  const copy = DEC12_S2_COPY[locale].notice;
  const last = state?.kind === "waiting" && state.last;
  return state ? <FreeFlowNoticeView state={state} websiteId={websiteId} copy={last ? { ...copy, waitingBody: DEC16_FREE_FLOW[locale].noticeWaitingLast } : copy} /> : null;
}
