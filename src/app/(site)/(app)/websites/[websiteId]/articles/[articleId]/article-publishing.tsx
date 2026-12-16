"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Info,
  Loader2,
  Send,
  Upload,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/workspace/notice";
import { WorkspaceSection } from "@/components/workspace/section";
import { draftRefusalText, type ArticleDeliveryCopy } from "@/lib/i18n/article-delivery";
import type { Locale } from "@/lib/i18n/config";
import type { OwnerPublishedCopy } from "@/lib/i18n/dec16-live";
import { MANUAL_PUBLISH_COPY } from "@/lib/i18n/dec17-articles-delivery";
import { format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

import { ConfirmDialog } from "./confirm-dialog";
import { publishFailureText } from "./failure-copy";
import { ManualPublish } from "./manual-publish";
import type { PublishFacts, PublishPlan } from "./publish-state";

type Line = { icon: LucideIcon; tone: "progress" | "info" | "success" | "warning" | "danger"; text: string; detail?: string };

const TONE_CLASS: Record<Line["tone"], string> = {
  progress: "text-foreground",
  info: "text-foreground",
  success: "text-emerald-800 dark:text-emerald-400",
  warning: "text-amber-900 dark:text-amber-400",
  danger: "text-foreground",
};

const ICON_CLASS: Record<Line["tone"], string> = {
  progress: "text-primary",
  info: "text-muted-foreground",
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-destructive",
};

/** What is happening now (a hold, or work in progress), if anything. */
function currentLine(input: {
  facts: PublishFacts;
  plan: PublishPlan;
  working: boolean;
  awaiting: boolean;
  pressExpired: boolean;
  pressTime: string | null;
  t: Messages["app"]["editor"];
  delivery: ArticleDeliveryCopy;
}): Line | null {
  const { facts, plan, t, delivery } = input;
  if (input.working) return { icon: Loader2, tone: "progress", text: t.stateWriting };
  if (facts.frozen) return { icon: AlertTriangle, tone: "warning", text: t.stateFrozen };
  // The two-step flow: the team has a newer copy. Publish stays if what is on this page is approved, and sends it.
  if (facts.withTeam && !facts.delivering && (facts.liveOnSite || facts.review !== "pending")) {
    return { icon: Info, tone: "info", text: facts.liveOnSite ? delivery.withTeamLive : delivery.withTeam };
  }
  if (facts.review === "pending") return { icon: AlertTriangle, tone: "warning", text: facts.reviewSource === "research" ? t.stateResearchPending : t.stateReviewPending };
  if (facts.review === "changed") return { icon: AlertTriangle, tone: "warning", text: facts.reviewSource === "research" ? t.stateResearchChanged : t.stateReviewChanged };
  if (facts.delivering) return { icon: Loader2, tone: "progress", text: t.stateDelivering };
  if (input.awaiting && !input.pressExpired) {
    return { icon: Loader2, tone: "progress", text: format(t.stateQueued, { time: input.pressTime ?? "" }) };
  }
  if (input.awaiting) return { icon: AlertTriangle, tone: "warning", text: t.stateQueuedLong };
  if (plan.mode === "pluginWaiting") {
    return {
      icon: Loader2,
      tone: "progress",
      text: format(t.statePluginWaiting, { mode: plan.as === "draft" ? t.modeDraft : t.modeLive }),
    };
  }
  if (facts.uncertain) return { icon: AlertTriangle, tone: "warning", text: t.stateUncertain };
  // On the site as a draft, and the plugin can publish it: what the one button does here.
  if (facts.twoStep && facts.review === "approved" && !facts.liveOnSite && facts.lastOutcome.kind === "draft" && plan.mode === "actions" && facts.destination.kind === "plugin") {
    return { icon: CheckCircle2, tone: "success", text: delivery.pluginDraftReady };
  }
  // Finished and not on the site yet: step 2 of the two-step flow, said plainly.
  if (facts.twoStep && facts.review === "approved" && !facts.liveOnSite && facts.lastOutcome.kind === "none" && plan.mode !== "connect") {
    const auto = facts.plannedInFuture && facts.planned ? facts.autoPublish : "off";
    return {
      icon: CheckCircle2,
      tone: "success",
      text:
        auto === "live"
          ? format(delivery.readyAutoLive, { date: facts.planned ?? "" })
          : auto === "draft"
            ? format(delivery.readyAutoDraft, { date: facts.planned ?? "" })
            : delivery.ready,
    };
  }
  return null;
}

/**
 * The latest recorded result of sending it. `nothingToPress`: the plugin's side of
 * it is out of the customer's hands (a failed press goes round its feed again), so
 * the failure's "try again" is left out rather than pointing at no button.
 */
function outcomeLine(facts: PublishFacts, t: Messages["app"]["editor"], delivery: ArticleDeliveryCopy, owner: OwnerPublishedCopy, nothingToPress: boolean): Line {
  const outcome = facts.lastOutcome;
  switch (outcome.kind) {
    case "ownerPublished":
      return { icon: CheckCircle2, tone: "success", text: owner.found };
    case "live":
      return { icon: CheckCircle2, tone: "success", text: format(t.stateLive, { date: outcome.when }) };
    case "draft":
      return { icon: CircleDashed, tone: "info", text: format(t.stateDraft, { date: outcome.when }) };
    case "scheduled":
      return { icon: CircleDashed, tone: "info", text: format(t.stateScheduled, { date: outcome.when }) };
    case "delivered":
      return { icon: Info, tone: "info", text: format(t.stateDelivered, { date: outcome.when }) };
    case "pluginUnconfirmed":
      return { icon: AlertTriangle, tone: "warning", text: format(t.statePluginUnconfirmed, { date: outcome.when }) };
    case "failed":
      return {
        icon: XCircle,
        tone: "danger",
        text: format(t.stateFailed, { date: outcome.when }),
        detail: nothingToPress ? undefined : publishFailureText(outcome.errorKind, t),
      };
    case "refused":
      return { icon: AlertTriangle, tone: "warning", text: draftRefusalText(outcome.refusal, delivery) };
    default:
      return { icon: Info, tone: "info", text: t.stateNotSent };
  }
}

function StateLine({ line, id }: { line: Line; id?: string }) {
  const Icon = line.icon;
  return (
    <div id={id} className={cn("flex items-start gap-2 text-sm", TONE_CLASS[line.tone])}>
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          ICON_CLASS[line.tone],
          Icon === Loader2 && "animate-spin motion-reduce:animate-none",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-0.5">
        <p>{line.text}</p>
        {line.detail ? <p className="text-muted-foreground">{line.detail}</p> : null}
      </div>
    </div>
  );
}

/**
 * Where the article goes, where it stands, and the two publishing actions -
 * kept apart from Save (the save bar) and Rewrite (its own section) so the
 * three are never confused. Every state is the server's: "queued" stays
 * queued until a delivery is recorded.
 */
export function ArticlePublishing({
  websiteId,
  plan,
  facts,
  working,
  canEdit,
  pressing,
  awaiting,
  pressExpired,
  pressTime,
  pressError,
  pluginNotice,
  checking,
  onPublish,
  onCheckAgain,
  className,
  t,
  tCommon,
  delivery,
  owner,
  locale = "en",
  manual = null,
}: {
  websiteId: string;
  plan: PublishPlan;
  facts: PublishFacts;
  working: boolean;
  canEdit: boolean;
  /** The press waiting for the server's answer. */
  pressing: "publish" | "draft" | null;
  /** A queued press whose result has not been recorded yet. */
  awaiting: boolean;
  pressExpired: boolean;
  pressTime: string | null;
  pressError: string | null;
  /** The WordPress plugin's immediate answer to a press. */
  pluginNotice: { tone: "success" | "warning"; text: string; href?: string } | null;
  checking: boolean;
  onPublish: (status: "publish" | "draft") => void;
  onCheckAgain: () => void;
  className?: string;
  t: Messages["app"]["editor"];
  tCommon: Messages["app"]["common"];
  delivery: ArticleDeliveryCopy;
  owner: OwnerPublishedCopy;
  locale?: Locale;
  /** Publishing by hand: the saved article may leave RepGet (checkReleasable). Null when it may not. */
  manual?: { downloadHref: string; unsaved: boolean } | null;
}) {
  const statusId = useId();
  const unsavedId = useId();
  const liveSentId = useId();
  const draftSentId = useId();
  const now = currentLine({ facts, plan, working, awaiting, pressExpired, pressTime, t, delivery });
  const destination = facts.destination;
  const outcome = outcomeLine(facts, t, delivery, owner, destination.kind === "plugin" && plan.mode !== "actions");

  const actions = plan.mode === "actions" ? plan : null;
  const blocked = actions?.blocked ?? null;
  const busy = pressing !== null;
  const liveSent = Boolean(actions && !blocked && actions.publishAlreadySent);
  const draftSent = Boolean(actions && !blocked && actions.draftAlreadySent);
  /** Each button is described by the reason it waits: a hold (the status line), unsaved edits, or its own version already sent. */
  const describedBy = (own: string | null) =>
    [blocked === "unsaved" ? unsavedId : blocked ? statusId : null, own].filter(Boolean).join(" ") || undefined;

  /** Send as draft. On a live post it asks first (the dialog's trigger opens it), since a draft can take the post offline. */
  const draftButton = (confirmFirst: boolean, disabled: boolean) => (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      aria-describedby={describedBy(draftSent ? draftSentId : null)}
      onClick={confirmFirst ? undefined : () => onPublish("draft")}
    >
      {pressing === "draft" ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
      {t.sendAsDraft}
    </Button>
  );

  /*
    What the customer can do. Under the two-step flow it comes first, above the
    facts: it is the one thing they are here for, and on a small laptop it would
    otherwise start below the fold.
  */
  const connectBlock = canEdit && plan.mode === "connect" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {facts.liveOnSite ? MANUAL_PUBLISH_COPY[locale].liveNotConnected : facts.twoStep ? delivery.readyConnect : t.connectHelp}
          </p>
          {/* Wraps: "Website verbinden, um zu veröffentlichen" is wider than this panel on a phone or beside the article. */}
          <Button asChild className="h-auto min-h-8 whitespace-normal text-left">
            <Link href={`/websites/${websiteId}/integrations`}>
              <Upload aria-hidden="true" />
              {t.connectToPublish}
            </Link>
          </Button>
          {manual && !facts.liveOnSite ? <ManualPublish downloadHref={manual.downloadHref} unsaved={manual.unsaved} locale={locale} /> : null}
        </div>
      ) : null;

  const actionsBlock = actions ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {/* The two-step flow's one Publish action: no second button. */}
            {facts.twoStep ? null : actions.confirmDraft ? (
              <ConfirmDialog
                trigger={draftButton(true, busy || blocked !== null || actions.draftAlreadySent)}
                disabled={busy || blocked !== null || actions.draftAlreadySent}
                title={t.confirmDraftTitle}
                confirmLabel={t.sendAsDraft}
                cancelLabel={tCommon.cancel}
                onConfirm={() => onPublish("draft")}
              >
                <p>{t.confirmDraftBody}</p>
              </ConfirmDialog>
            ) : (
              draftButton(false, busy || blocked !== null || actions.draftAlreadySent)
            )}
            <Button
              type="button"
              disabled={busy || blocked !== null || actions.publishAlreadySent}
              aria-describedby={describedBy(liveSent ? liveSentId : null)}
              onClick={() => onPublish("publish")}
            >
              {pressing === "publish" ? (
                <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              {actions.publishLabel === "update" ? t.updatePost : t.publish}
            </Button>
          </div>
          {blocked === "unsaved" ? (
            <p id={unsavedId} className="text-xs leading-5 text-muted-foreground">
              {t.blockedUnsaved}
            </p>
          ) : null}
          {liveSent ? (
            <p id={liveSentId} className="text-xs leading-5 text-muted-foreground">
              {facts.publishedInWordPress ? delivery.publishedInWordPress : t.alreadySentLive}
            </p>
          ) : null}
          {draftSent && !facts.twoStep ? (
            <p id={draftSentId} className="text-xs leading-5 text-muted-foreground">
              {t.alreadySentDraft}
            </p>
          ) : null}
          {facts.plannedInFuture && !facts.liveOnSite && !blocked ? (
            <p className="text-xs leading-5 text-muted-foreground">{t.beforePlanned}</p>
          ) : null}
          {facts.uncertain && !facts.liveOnSite ? (
            <p className="text-xs leading-5 text-muted-foreground">{t.uncertainPublishNote}</p>
          ) : null}
        </div>
      ) : null;

  return (
    <WorkspaceSection
      id="article-publishing"
      icon={Send}
      title={t.publishingTitle}
      description={t.publishingHelp}
      className={className}
      bodyClassName="space-y-4"
    >
      {/* Announced as it changes: queued, delivering, the result. */}
      <div role="status" aria-live="polite" className="space-y-2">
        {now ? <StateLine line={now} id={statusId} /> : null}
        <StateLine line={outcome} />
      </div>

      {now && awaiting && pressExpired ? (
        <Button type="button" variant="outline" size="sm" disabled={checking} onClick={onCheckAgain}>
          {checking ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {t.checkAgain}
        </Button>
      ) : null}

      {facts.twoStep ? connectBlock : null}
      {facts.twoStep ? actionsBlock : null}

      <dl className="grid gap-3 text-sm sm:grid-cols-3 xl:grid-cols-1">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t.destinationLabel}</dt>
          <dd className="mt-0.5 font-medium wrap-anywhere">
            {destination.kind === "direct"
              ? destination.site
                ? `${destination.name} · ${destination.site}`
                : destination.name
              : destination.kind === "plugin"
                ? t.destinationPlugin
                : t.destinationNone}
          </dd>
          <dd className="mt-0.5">
            <Link
              href={`/websites/${websiteId}/integrations`}
              className="rounded-sm text-xs font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {t.manageConnection}
            </Link>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t.plannedLabel}</dt>
          <dd className="mt-0.5 font-medium">{facts.planned ?? t.plannedNone}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t.autoLabel}</dt>
          <dd className="mt-0.5 font-medium">
            {facts.autoPublish === "live" ? t.autoOnLive : facts.autoPublish === "draft" ? t.autoOnDraft : t.autoOff}
          </dd>
        </div>
      </dl>

      {plan.mode === "ownPage" ? <Notice tone="info">{owner.ownPage}</Notice> : null}
      {plan.mode === "pluginPublished" ? <Notice tone="info">{t.statePluginPublished}</Notice> : null}
      {plan.mode === "pluginDraft" ? <Notice tone="info">{delivery.pluginDraftNote}</Notice> : null}

      {facts.twoStep ? null : connectBlock}
      {facts.twoStep ? null : actionsBlock}

      {pressError ? (
        <Notice tone="danger" role="alert">
          {pressError}
        </Notice>
      ) : null}

      {pluginNotice ? (
        <Notice tone={pluginNotice.tone} role="status">
          <p>{pluginNotice.text}</p>
          {pluginNotice.href ? (
            <a
              href={pluginNotice.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {t.viewOnSite}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </Notice>
      ) : null}
    </WorkspaceSection>
  );
}
