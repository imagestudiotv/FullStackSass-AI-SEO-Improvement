"use client";

import { Clock, ExternalLink, Rocket, Save, Send, SkipForward } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/workspace/notice";
import type { Locale } from "@/lib/i18n/config";
import { SOCIAL_FORMATS_COPY } from "@/lib/i18n/dec12-s5";
import { SOCIAL_READY_COPY } from "@/lib/i18n/dec16-social";
import { format, formatDate } from "@/lib/i18n/format";
import { OPPORTUNITIES_COPY } from "@/lib/i18n/opportunities";
import {
  editScheduledPost,
  postScheduledNow,
  publishPinNow,
  saveSocialAltText,
  saveSocialDraft,
  saveTypedPinBoard,
  setPinterestBoard,
  skipSocialSuggestion,
} from "@/lib/social/actions";
import { altTextProblem, cleanAltText, pinAltText, type SocialFormatSwitches } from "@/lib/social/capabilities";
import { communityOf } from "@/lib/social/mention";
import { isSocialPlatform, PLATFORMS } from "@/lib/social/platforms";

import { discussionUrl, latest, pasteText, platformName, postedLink, stageOf, whereOf, type AccountView, type SuggestionView } from "./opportunities";
import { NetworkShareCard } from "../videos/network-share-card";
import { BoardReminder, PinAltField, PinBoardField, PinBoardPicker } from "../videos/social-formats";
import { Ago, atTime, CopyTextButton, PlatformTile, postLabel, useOneClickPost, useSocialAction, type T } from "./social-shared";

/** A row's headline: the discussion it answers, or the own post's title. */
export function headline(row: SuggestionView, t: T): string {
  const name = platformName(row.platform);
  if (row.kind === "reply") return row.threadTitle || format(t.replyOn, { platform: name });
  return row.title || format(t.postOn, { platform: name });
}

/**
 * The review drawer (client's design, 2026-11-03): the discussion, the text
 * to edit, and what can be done with it at its stage - post a suggestion or
 * a draft with one click, save a draft, edit or publish a scheduled post now,
 * or read what was posted. Full width on a phone; Escape closes it.
 */
export function ReviewSheet({
  suggestion,
  open,
  onOpenChange,
  ...props
}: {
  suggestion: SuggestionView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  websiteId: string;
  /** An editor, and the platform is in the plan (a trial: Quora only). */
  editable: boolean;
  canEdit: boolean;
  account: AccountView | null;
  priceLabel: string;
  /** The Admin switches of 2026-12-12 (lib/social/format-switches.ts): a Pin's alt text and board here while pinterest_alt_text is on. */
  formats?: SocialFormatSwitches;
  /** The connected Pinterest account's boards, as the page read them. */
  boards?: string[];
  /** The board typed for posting Pins by hand, without a connected account. */
  pinBoard?: string | null;
  /** RepGet publishes nothing for this website: no "Publish with RepGet". */
  manualOnly?: boolean;
  locale: Locale;
  t: T;
}) {
  return (
    <Sheet open={open && suggestion !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        closeLabel={props.t.close}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
      >
        {/* Keyed: another suggestion starts from its own text, not the last one's edit. */}
        {suggestion ? <Review key={suggestion.id} suggestion={suggestion} onDone={() => onOpenChange(false)} {...props} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Review({
  suggestion,
  onDone,
  websiteId,
  editable,
  canEdit,
  account,
  priceLabel,
  formats,
  boards = [],
  pinBoard = null,
  manualOnly = false,
  locale,
  t,
}: {
  suggestion: SuggestionView;
  onDone: () => void;
  websiteId: string;
  editable: boolean;
  canEdit: boolean;
  account: AccountView | null;
  priceLabel: string;
  formats?: SocialFormatSwitches;
  boards?: string[];
  pinBoard?: string | null;
  manualOnly?: boolean;
  locale: Locale;
  t: T;
}) {
  const id = useId();
  const action = useSocialAction(t, priceLabel);
  const { run } = action;
  const oneClickPost = useOneClickPost(websiteId, t, OPPORTUNITIES_COPY[locale], priceLabel);
  const pending = action.pending || oneClickPost.pending;
  const [body, setBody] = useState(suggestion.body);
  const [title, setTitle] = useState(suggestion.title ?? "");
  const platform = isSocialPlatform(suggestion.platform) ? suggestion.platform : null;
  const spec = platform ? PLATFORMS[platform] : null;
  const hasTitle = Boolean(spec?.titleMax) && suggestion.kind === "post";
  const stage = stageOf(suggestion.status);
  const oneClick = stage === "suggested" || stage === "draft" || stage === "failed";
  const writable = editable && (oneClick || stage === "scheduled");
  const edited = body.trim() !== suggestion.body.trim() || (hasTitle && title.trim() !== (suggestion.title ?? "").trim());
  const name = platformName(suggestion.platform);
  const where = whereOf(suggestion);
  const discussion = discussionUrl(suggestion);
  // A reply's community and its rules (lib/social/mention.ts): read before posting, warned where self-promotion is removed.
  const community = suggestion.kind === "reply" ? communityOf(suggestion.platform, discussion) : null;
  const copy = OPPORTUNITIES_COPY[locale];
  const posted = postedLink(suggestion);
  const max = spec?.maxLength ?? 4000;
  const tooLong = body.length > max;
  const invalid = body.trim().length === 0 || tooLong;
  const text = pasteText(hasTitle ? title : null, body);
  const edit = { body, title: hasTitle ? title : undefined };

  const postNow = () => oneClickPost.post(suggestion, text, edit, onDone);

  // A Pin's alt text and board (switch pinterest_alt_text): the AI's text or the saved edit, else one from the title; saved on leaving the field.
  const formatsCopy = SOCIAL_FORMATS_COPY[locale];
  const pinExtras = Boolean(formats?.pinterestAlt) && suggestion.platform === "pinterest" && suggestion.kind === "post" && stage !== "published";
  const fallbackAlt = pinAltText(null, suggestion.title) ?? "";
  const [alt, setAlt] = useState(suggestion.altText ?? fallbackAlt);
  const [savedAlt, setSavedAlt] = useState<string | null>(suggestion.altText ?? null);
  async function saveAlt() {
    if (!pinExtras || !writable) return;
    // Emptied: the text that would be sent comes back, so what is shown is what is sent.
    if (altTextProblem(alt) === "empty") setAlt(savedAlt ?? fallbackAlt);
    if (altTextProblem(alt)) return;
    const clean = cleanAltText(alt);
    if (clean === savedAlt || (savedAlt === null && clean === fallbackAlt)) return;
    setSavedAlt(clean);
    const result = await saveSocialAltText(websiteId, suggestion.id, clean).catch(() => null);
    if (result?.ok) toast.success(formatsCopy.alt.saved);
    else toast.error(formatsCopy.failed);
  }

  // The board (2026-12-16): the connected account's, else the name typed for posting by hand. RepGet posts straight to the first; the second is a reminder.
  const ready = SOCIAL_READY_COPY[locale];
  const connected = Boolean(account?.connected);
  const [board, setBoard] = useState<string | null>(connected ? (account?.target ?? null) : pinBoard);
  const byHand = pinExtras && writable && oneClick;
  const canPublishPin = byHand && connected && !manualOnly && !suggestion.tried && stage !== "failed" && Boolean(account?.autoPost && account.autoPostable && !account.paused && suggestion.imageUrl);
  const altWrong = pinExtras && ["too_long", "has_link"].includes(altTextProblem(alt) ?? "");
  const publishPin = () =>
    run(
      async () => {
        await saveAlt();
        return publishPinNow(websiteId, suggestion.id, edit);
      },
      { success: format(ready.publish.sent, { board: board ?? "" }), then: onDone },
    );
  const copyPart = (value: string, label: string) => (byHand ? <CopyTextButton text={value} label={label} variant="ghost" t={t} /> : null);

  // A scheduled own post moves to Drafts rather than going away (client, 2026-11-03).
  const skip = () =>
    run(() => skipSocialSuggestion(websiteId, suggestion.id), {
      then: onDone,
      ...(suggestion.status === "scheduled" ? { success: t.movedToDrafts } : {}),
    });

  return (
    <>
      <SheetHeader className="gap-2 border-b px-5 py-5 pr-12 sm:px-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-wider text-primary-strong">{t.eyebrow[stage]}</p>
        <SheetTitle className="text-lg leading-snug font-semibold tracking-tight">{headline(suggestion, t)}</SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <PlatformTile platform={suggestion.platform} size="sm" />
          <span className="font-semibold text-foreground/80">{name}</span>
          <span aria-hidden="true">/</span>
          <span>{where ?? t.ownProfile}</span>
          <span aria-hidden="true">/</span>
          <Ago value={latest(suggestion)} locale={locale} />
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
        {stage === "failed" ? (
          <Notice
            tone="warning"
            action={
              suggestion.error === "not_enough_credits" ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/credits/buy">{t.buyCredits}</Link>
                </Button>
              ) : null
            }
          >
            {suggestion.error === "not_enough_credits"
              ? t.failedCredits
              : suggestion.error === "unconfirmed"
                ? ready.notes.unconfirmed
                : t.errors.free_posts_used}
          </Notice>
        ) : null}
        {!canEdit ? <Notice>{t.errors.view_only}</Notice> : !editable ? <Notice>{t.errors.not_included}</Notice> : null}

        <section aria-labelledby={`${id}-original`} className="space-y-2">
          <h3 id={`${id}-original`} className="text-xs font-semibold">
            {t.original}
          </h3>
          {suggestion.threadUrl ? (
            <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
              {suggestion.threadTitle ? <p className="font-medium">{suggestion.threadTitle}</p> : null}
              {suggestion.threadSnippet ? <p className="line-clamp-6 text-muted-foreground">{suggestion.threadSnippet}</p> : null}
              {discussion ? (
                <a
                  href={discussion}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium underline-offset-4 hover:underline"
                >
                  {t.openThread}
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{format(t.ownPostNote, { platform: name })}</p>
          )}
          {suggestion.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the article's own picture, on its own host
            <img src={suggestion.imageUrl} alt="" className="h-32 w-auto rounded-lg border object-cover" />
          ) : null}
        </section>

        {writable && suggestion.kind === "reply" ? (
          <Notice
            tone={community?.noPromotion ? "warning" : undefined}
            action={
              community?.rulesUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={community.rulesUrl} target="_blank" rel="noopener noreferrer">
                    {format(copy.communityRules, { community: community.name ?? "" })}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </Button>
              ) : null
            }
          >
            {community?.noPromotion ? format(copy.communityStrict, { community: community.name ?? "" }) : copy.replyNatural}
          </Notice>
        ) : null}

        {writable && suggestion.platform === "linkedin" ? <Notice>{copy.linkedinNote}</Notice> : null}

        {writable && account?.inWarmup ? (
          <Notice>{format(t.warmup, { date: formatDate(account.warmupEndsAt, locale, { day: "numeric", month: "long" }) })}</Notice>
        ) : null}

        {writable && !account ? <Notice>{format(OPPORTUNITIES_COPY[locale].noAccountNote, { platform: name })}</Notice> : null}

        {hasTitle ? (
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${id}-title`} className="text-xs font-semibold">
                {t.titleLabel}
              </label>
              {copyPart(title, ready.pin.copyTitle)}
            </div>
            {writable ? (
              <Input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={spec?.titleMax} />
            ) : (
              <p id={`${id}-title`} className="text-sm font-medium">
                {suggestion.title}
              </p>
            )}
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${id}-body`} className="text-xs font-semibold">
              {suggestion.kind === "reply" ? t.replyField : t.postField}
            </label>
            {copyPart(body, ready.pin.copyDescription)}
          </div>
          {writable ? (
            <>
              <Textarea
                id={`${id}-body`}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={Math.min(14, Math.max(7, Math.ceil(body.length / 60)))}
                aria-describedby={`${id}-count ${id}-help`}
                aria-invalid={tooLong || undefined}
              />
              <div className="flex items-start justify-between gap-3 text-xs">
                <p id={`${id}-help`} className="text-muted-foreground">
                  {t.editHelp}
                </p>
                <p id={`${id}-count`} className={`shrink-0 tabular-nums ${tooLong ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                  {format(t.characters, { count: String(body.length), max: String(max) })}
                </p>
              </div>
            </>
          ) : (
            <>
              <p id={`${id}-body`} className="rounded-lg border bg-muted/40 p-3 text-sm whitespace-pre-wrap">
                {suggestion.body}
              </p>
              {stage === "published" ? <p className="text-xs text-muted-foreground">{t.postedHelp}</p> : null}
            </>
          )}
        </div>

        {pinExtras ? (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
            {byHand && suggestion.link ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`${id}-link`} className="text-xs font-medium text-muted-foreground">
                    {ready.pin.link}
                  </label>
                  {copyPart(suggestion.link, ready.pin.copyLink)}
                </div>
                <Input id={`${id}-link`} value={suggestion.link} readOnly />
              </div>
            ) : null}
            {!writable ? null : connected ? (
              <PinBoardPicker
                websiteId={websiteId}
                canEdit={writable}
                copy={formatsCopy}
                source={{ boards, current: account?.target ?? null, save: (name) => setPinterestBoard(websiteId, name) }}
                onBoard={setBoard}
              />
            ) : (
              <PinBoardField value={pinBoard} canEdit={writable} copy={formatsCopy} ready={ready} save={(name) => saveTypedPinBoard(websiteId, name)} onBoard={setBoard} />
            )}
            <PinAltField
              value={alt}
              onChange={setAlt}
              onDone={() => void saveAlt()}
              suggested={savedAlt === null && alt === fallbackAlt}
              canEdit={writable}
              copy={formatsCopy}
              action={copyPart(cleanAltText(alt), ready.pin.copyAlt)}
            />
          </div>
        ) : null}

        {/* RepGet Network as a place to publish (client, 22 Dec 2026): an own post, never a reply in someone's discussion. */}
        {suggestion.kind === "post" ? <NetworkShareCard websiteId={websiteId} source="social" sourceId={suggestion.id} body={body} canEdit={canEdit} locale={locale} /> : null}

        {stage === "scheduled" && suggestion.scheduledFor ? (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
            <p className="flex items-start gap-2 text-sm font-medium">
              <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span suppressHydrationWarning>{format(t.scheduled, { time: atTime(suggestion.scheduledFor, locale) })}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {writable ? (
                <Button size="sm" disabled={pending || edited} onClick={() => run(() => postScheduledNow(websiteId, suggestion.id), { then: onDone })}>
                  <Send aria-hidden="true" />
                  {t.postNow}
                </Button>
              ) : null}
              <CopyTextButton text={text} t={t} />
              {writable ? (
                <Button size="sm" variant="ghost" disabled={pending} onClick={skip}>
                  <SkipForward aria-hidden="true" />
                  {t.skip}
                </Button>
              ) : null}
            </div>
            {writable && edited ? <p className="text-xs text-muted-foreground">{t.saveFirst}</p> : null}
          </div>
        ) : null}
        {stage === "publishing" ? <p className="text-sm text-muted-foreground">{t.publishing}</p> : null}
        {stage === "published" && suggestion.postedAt ? (
          <p className="text-sm text-muted-foreground">
            {format(t.posted, { date: formatDate(suggestion.postedAt, locale, { day: "numeric", month: "long" }) })}
          </p>
        ) : null}
      </div>

      {/* A viewer's scheduled post has nothing here: its Copy is in the schedule box above. */}
      {stage === "scheduled" && !writable ? null : (
        <SheetFooter className="mt-0 flex-row flex-wrap items-center justify-end gap-2 border-t px-5 py-4 sm:px-6">
          {byHand ? <BoardReminder board={board} ready={ready} className="basis-full" /> : null}
          {writable && oneClick ? (
            <>
              <Button size="sm" variant="ghost" className="mr-auto" disabled={pending} onClick={skip}>
                <SkipForward aria-hidden="true" />
                {t.skip}
              </Button>
              <CopyTextButton text={text} label={t.copyText} variant="ghost" t={t} />
              {stage !== "failed" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending || !edited || invalid}
                  onClick={() => run(() => saveSocialDraft(websiteId, suggestion.id, edit), { success: t.draftSaved, then: onDone })}
                >
                  <Save aria-hidden="true" />
                  {t.saveDraft}
                </Button>
              ) : null}
              <Button size="sm" variant={canPublishPin && board ? "outline" : "default"} disabled={pending || invalid} onClick={postNow}>
                <Send aria-hidden="true" />
                {pending ? t.posting : postLabel(t, priceLabel)}
              </Button>
              {/* The connected account: the Pin goes straight to the chosen board, so this is the first choice. */}
              {canPublishPin && board ? (
                <Button size="sm" disabled={pending || invalid || altWrong} onClick={publishPin}>
                  <Rocket aria-hidden="true" />
                  {format(ready.publish.toBoard, { board })}
                </Button>
              ) : null}
            </>
          ) : writable && stage === "scheduled" ? (
            <Button
              size="sm"
              disabled={pending || !edited || invalid}
              onClick={() => run(() => editScheduledPost(websiteId, suggestion.id, edit), { success: t.saved, then: onDone })}
            >
              <Save aria-hidden="true" />
              {t.saveEdit}
            </Button>
          ) : (
            <>
              <CopyTextButton text={text} label={t.copyText} variant="ghost" t={t} />
              {posted || (stage === "published" && discussion) ? (
                <Button asChild size="sm" variant="outline">
                  <a href={posted ?? discussion ?? "#"} target="_blank" rel="noopener noreferrer">
                    {posted ? t.viewPost : t.openThread}
                    <ExternalLink aria-hidden="true" />
                  </a>
                </Button>
              ) : null}
            </>
          )}
        </SheetFooter>
      )}
    </>
  );
}
