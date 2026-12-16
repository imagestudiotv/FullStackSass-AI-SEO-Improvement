import { ArrowRight, Calendar, CircleCheck, Eye, FileText } from "lucide-react";
import Link from "next/link";

import { PublishNowButton } from "@/components/articles/publish-now-button";
import { Button } from "@/components/ui/button";
import type { PublishingQueue, QueueArticle } from "@/lib/articles/publishing-queue-state";
import { articleTitleText } from "@/lib/i18n/article-delivery";
import type { Locale } from "@/lib/i18n/config";
import { NUDGE_NEWEST_COPY } from "@/lib/i18n/dec16-live";
import { format, formatDate, formatNumber, plural } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { cn } from "@/lib/utils";

import { PublishingNudge } from "./publishing-nudge";

/**
 * The publishing centre on Home (client, 2026-12-04, design
 * repget-publishing-experience-v2.html: "No one is posting articles because
 * they don't understand ... where to find it"). Three pieces, all from one
 * PublishingQueue (lib/articles/publishing-queue.ts) so they cannot disagree:
 *
 *  - PublishingCard: the top of the page, the next article to act on.
 *  - PublishingProgressCard: published / ready / scheduled, next to Backlinks.
 *  - PublishingReminder: the bottom-right reminder, for people who can act.
 */

/** A title for the small reminder: cut between words. */
export function shortTitle(title: string, max = 80): string {
  if (title.length <= max) return title;
  const cut = title.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).trimEnd()}…`;
}

/** Today as the queue's days are kept: YYYY-MM-DD, UTC. */
export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function articleHref(websiteId: string, articleId: string): string {
  return `/websites/${websiteId}/articles/${articleId}`;
}

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-[10px] font-semibold uppercase tracking-[0.65px] text-primary", className)}>{children}</p>;
}

/** The design's .badge.approved / .badge.review. */
function StateBadge({ state, copy }: { state: QueueArticle["state"]; copy: PublishingCenterCopy }) {
  const approved = state === "approved";
  const Icon = approved ? CircleCheck : FileText;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-[7px] py-0.5 text-[10.5px] font-semibold leading-[1.35]",
        approved
          ? "border-[#c4ebd7] bg-[#eafaf2] text-[#087a52] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "border-[#f1d8c7] bg-[#fff5ee] text-[#ab4309] dark:border-primary/30 dark:bg-primary/15 dark:text-primary",
      )}
    >
      <Icon className="size-[13px]" aria-hidden="true" />
      {copy.state[state]}
    </span>
  );
}

/* ------------------------------------------------------------------------ */

export function PublishingCard({
  websiteId,
  queue,
  copy,
  locale,
  canAct,
  today = utcToday(),
}: {
  websiteId: string;
  queue: PublishingQueue;
  copy: PublishingCenterCopy;
  locale: Locale;
  /** Owners and editors. A viewer is shown the article, not offered to publish it. */
  canAct: boolean;
  today?: string;
}) {
  const top = queue.next[0] ?? null;
  return (
    <section
      aria-labelledby="publishing-title"
      className="min-w-0 overflow-hidden rounded-xl border border-[#e4d7cc] bg-card dark:border-border"
    >
      <div className="flex items-center justify-between gap-[15px] border-b border-[#eee6de] bg-linear-110 from-[#fff9f4] from-0% to-card to-71% px-[18px] pt-[17px] pb-[14px] max-md:items-start max-sm:block max-sm:p-3.5 dark:border-border dark:from-primary/10">
        <div className="flex items-start gap-2">
          <div className="hidden size-10 flex-none place-items-center rounded-[10px] border border-[#f4dccb] bg-[#fff0e4] text-primary md:grid dark:border-primary/30 dark:bg-primary/15">
            <FileText className="size-[21px]" aria-hidden="true" />
          </div>
          <div>
            <Eyebrow>{copy.eyebrow}</Eyebrow>
            <h2 id="publishing-title" className="mt-[3px] mb-1 text-xl font-semibold leading-[1.35] tracking-[-0.55px] max-lg:text-lg">
              {top ? plural(copy.readyTitle, queue.ready) : copy.caughtUpTitle}
            </h2>
            <p className="max-w-[660px] text-xs text-muted-foreground">
              {top ? (top.state === "approved" ? copy.bodyApproved : copy.bodyReview) : copy.caughtUpBody}
            </p>
          </div>
        </div>
      </div>

      <div className="px-[18px] pb-[11px] max-sm:px-3 max-sm:pb-[7px]">
        {top ? (
          <PublishingRow websiteId={websiteId} article={top} copy={copy} locale={locale} canAct={canAct} today={today} />
        ) : (
          <div className="mt-3 rounded-[7px] border border-dashed px-2.5 py-5 text-center text-xs text-muted-foreground">
            {copy.emptyNext}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eee] bg-[#fcfcfc] px-[18px] py-2.5 text-[11px] text-[#777] dark:border-border dark:bg-muted/20 dark:text-muted-foreground">
        <span className="flex items-center gap-2">
          <CircleCheck className="size-[13px] flex-none" aria-hidden="true" />
          {copy.inControl}
        </span>
        <Link
          href={`/websites/${websiteId}/content?tab=articles&filter=ready`}
          className="inline-flex min-h-[26px] items-center gap-1.5 px-0.5 py-1 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowRight className="size-[13px]" aria-hidden="true" />
          {copy.viewAll}
        </Link>
      </div>
    </section>
  );
}

/** The design's .pubarticle: one article, its state, and what to do with it. */
function PublishingRow({
  websiteId,
  article,
  copy,
  locale,
  canAct,
  today,
}: {
  websiteId: string;
  article: QueueArticle;
  copy: PublishingCenterCopy;
  locale: Locale;
  canAct: boolean;
  today: string;
}) {
  const href = articleHref(websiteId, article.id);
  const title = articleTitleText(article.title, locale);
  const when =
    article.plannedDay === today
      ? copy.todays
      : article.plannedDay
        ? format(copy.plannedOn, {
            date: formatDate(`${article.plannedDay}T00:00:00Z`, locale, { day: "numeric", month: "short", timeZone: "UTC" }),
          })
        : null;
  const help =
    copy.stateHelp[article.state] +
    (article.volume ? ` · ${format(copy.searches, { count: formatNumber(article.volume, locale) })}` : "");
  return (
    <div className="flex items-center gap-[11px] py-3 max-sm:flex-wrap max-sm:items-start">
      <div className="grid h-9 w-[34px] flex-none place-items-center rounded-[7px] border border-[#f0dfd0] bg-[#fff8f1] text-primary max-sm:hidden dark:border-primary/30 dark:bg-primary/10">
        <FileText className="size-[21px]" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 max-sm:min-w-[85%]">
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge state={article.state} copy={copy} />
          {when ? <span className="text-[11px] text-muted-foreground">{when}</span> : null}
        </div>
        <h3 className="my-0.5 text-[13px] font-semibold leading-[1.38]">
          <Link href={href} className="hover:underline">
            {title}
          </Link>
        </h3>
        <p className="text-[11px] text-[#777] dark:text-muted-foreground">
          {help}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5 max-sm:w-full max-sm:justify-start">
        <Button asChild variant="outline">
          <Link href={href}>
            <Eye aria-hidden="true" />
            {copy.preview}
          </Link>
        </Button>
        {!canAct ? null : article.state === "approved" ? (
          <PublishNowButton
            websiteId={websiteId}
            articleId={article.id}
            title={title}
            copy={copy}
            size="default"
            className="max-sm:flex-1"
          />
        ) : (
          <Button asChild className="max-sm:flex-1">
            <Link href={href}>
              <ArrowRight aria-hidden="true" />
              {copy.reviewPublish}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */

/** Replaces "Today's article" in the grid beside Backlinks: how much of what was written is live. */
export function PublishingProgressCard({
  websiteId,
  queue,
  copy,
  locale,
}: {
  websiteId: string;
  queue: PublishingQueue;
  copy: PublishingCenterCopy;
  locale: Locale;
}) {
  const { counts, ready } = queue;
  const total = queue.written || 1;
  const share = (n: number) => `${(100 * n) / total}%`;
  const top = queue.next[0] ?? null;
  const planHref = `/websites/${websiteId}/content`;
  const summary = plural(copy.progressSummary, queue.written, {
    published: formatNumber(counts.published, locale),
    total: formatNumber(queue.written, locale),
  });
  return (
    <section aria-labelledby="progress-title" className="min-w-0 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{copy.progressEyebrow}</p>
          <h2 id="progress-title" className="text-xl font-semibold">
            {copy.progressTitle}
          </h2>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={planHref}>
            <Calendar aria-hidden="true" />
            {copy.viewPlan}
          </Link>
        </Button>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted-foreground">{copy.publishedArticles}</dt>
          <dd className="text-3xl font-semibold tabular-nums">{formatNumber(counts.published, locale)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{copy.readyMetric}</dt>
          <dd className="text-3xl font-semibold tabular-nums text-primary">{formatNumber(ready, locale)}</dd>
        </div>
      </dl>

      <div role="img" aria-label={`${copy.progressTitle}: ${summary}`} className="mt-3.5 mb-[9px] flex h-[7px] overflow-hidden rounded-full bg-[#f1f1f1] dark:bg-muted">
        <span className="block h-full bg-[#36a474]" style={{ width: share(counts.published) }} />
        <span className="block h-full bg-[#dd7a38]" style={{ width: share(ready) }} />
        <span className="block h-full bg-[#799ccf]" style={{ width: share(counts.scheduled) }} />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>{summary}</span>
        <span className="tabular-nums">{Math.round((counts.published / total) * 100)}%</span>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
        <div>
          <p className="text-sm font-semibold">{copy.nextAction}</p>
          <p className="text-xs text-muted-foreground">
            {ready ? copy.nextActionReady : counts.scheduled ? copy.nextActionScheduled : copy.nextActionNone}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={top ? articleHref(websiteId, top.id) : planHref}>
            <ArrowRight aria-hidden="true" />
            {top ? copy.reviewNext : copy.viewPlan}
          </Link>
        </Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------ */

/**
 * The bottom-right reminder, for the people who can act on it (never a
 * viewer) and only while something is ready. What it hides behind (tomorrow,
 * or a week) is the person's, on the server
 * (lib/dashboard/publishing-nudge-state.ts): the page passes serverHidden.
 *
 * It names the article that became ready last, and its button opens that one:
 * the same sentence every day stops being read (client, 2026-12-16).
 */
export function PublishingReminder({
  websiteId,
  queue,
  copy,
  locale,
  canAct,
  serverHidden = false,
}: {
  websiteId: string;
  queue: PublishingQueue;
  copy: PublishingCenterCopy;
  locale: Locale;
  canAct: boolean;
  /** This person hid it already, on any device (publishingNudgeHidden). */
  serverHidden?: boolean;
}) {
  if (!canAct || queue.ready === 0 || queue.next.length === 0) return null;
  // The reminder speaks of the approved ones, or of those to review when none is approved: so does its name.
  const approved = queue.counts.approved > 0;
  const named = queue.next.filter((article) => article.state === (approved ? "approved" : "review"));
  const newest = (named.length > 0 ? named : queue.next).reduce((a, b) => ((b.readyAt ?? "") > (a.readyAt ?? "") ? b : a));
  const words = NUDGE_NEWEST_COPY[locale];
  const body = named.length > 1 ? (approved ? words.approvedMany : words.reviewMany) : approved ? words.approvedOne : words.reviewOne;
  return (
    <PublishingNudge
      websiteId={websiteId}
      readyIds={queue.next.map((article) => article.id)}
      approved={queue.counts.approved}
      review={queue.counts.review}
      href={articleHref(websiteId, newest.id)}
      body={format(body, { title: shortTitle(articleTitleText(newest.title, locale)) })}
      copy={copy}
      serverHidden={serverHidden}
    />
  );
}
