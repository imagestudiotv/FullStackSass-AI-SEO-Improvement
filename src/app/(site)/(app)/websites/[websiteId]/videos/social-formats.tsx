"use client";

import { Download, Film, Loader2, MapPin } from "lucide-react";
import { useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeLikeSelect } from "@/components/ui/native-like-select";
import { Textarea } from "@/components/ui/textarea";
import { ALT_TEXT_MAX, altTextProblem, CAPABILITIES, SLIDESHOW, type CapabilityPlatform } from "@/lib/social/capabilities";
import type { SocialFormatsCopy } from "@/lib/i18n/dec12-s5";
import type { SocialReadyCopy } from "@/lib/i18n/dec16-social";
import { format } from "@/lib/i18n/format";
import { chooseVideoPinterestBoard, makeVideoSlideshow, videoPinterestBoards } from "@/lib/video/publish-actions";
import { BOARD_NAME_MAX } from "@/lib/video/setting-marks";

import { downloadUrl } from "./logic";

/**
 * The parts of Review & publish added by Daniel's ticket of 2026-12-12
 * (lib/social/capabilities.ts): the Pin's alt text and board, the slideshow
 * Short for YouTube, and how slides go to X, Bluesky, Threads and LinkedIn.
 * Each is shown only while its Admin switch is on (the window decides).
 */

/**
 * The words for what one of these parts' actions answered: the alt text's
 * problems and the codes only they answer (lib/i18n/dec12-s5.ts), else the
 * part's own failure.
 */
export function formatsErrorText(copy: SocialFormatsCopy, result: { ok: boolean; error?: string } | null, fallback: string): string {
  const code = result && !result.ok ? result.error : undefined;
  if (code && code in copy.alt.problems) return copy.alt.problems[code as keyof SocialFormatsCopy["alt"]["problems"]];
  if (code && code in copy.errors) return copy.errors[code as keyof SocialFormatsCopy["errors"]];
  return fallback;
}

/** A toast this window needs comes at the top: the window's foot is at the bottom (publish-popup.tsx). */
const IN_WINDOW = { position: "top-center" } as const;

/**
 * The Pin's alt text: the AI's, edited here, counted against Pinterest's 500
 * characters and checked as typed; saved when the field is left (onDone).
 */
export function PinAltField(props: {
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
  /** The text is the title-based fallback, not the AI's or the customer's. */
  suggested: boolean;
  canEdit: boolean;
  copy: SocialFormatsCopy;
  /** Shown on a Bluesky video's tab: its help says the text goes with that video too. */
  bluesky?: boolean;
  /** A button beside the label: Copy, where the Pin is posted by hand. */
  action?: ReactNode;
}) {
  const { copy, value } = props;
  const id = useId();
  const length = [...value].length;
  const problem = altTextProblem(value);
  const shown = problem && (problem !== "empty" || length > 0) ? copy.alt.problems[problem] : null;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {copy.alt.label}
        </label>
        {props.action}
      </div>
      <Textarea
        id={id}
        rows={3}
        value={value}
        readOnly={!props.canEdit}
        aria-describedby={`${id}-hint`}
        aria-invalid={Boolean(shown) || undefined}
        className="min-h-16"
        onChange={(event) => props.onChange(event.target.value)}
        onBlur={props.onDone}
      />
      <div id={`${id}-hint`} className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
        <p className={shown ? "text-destructive" : undefined}>{shown ?? (props.suggested ? copy.alt.suggested : props.bluesky ? copy.alt.blueskyHelp : copy.alt.help)}</p>
        <p className={`shrink-0 tabular-nums ${length > ALT_TEXT_MAX ? "text-destructive" : ""}`}>
          {format(copy.alt.count, { count: String(length), max: String(ALT_TEXT_MAX) })}
        </p>
      </div>
    </div>
  );
}

/**
 * Where the board picker gets its boards and saves the choice: given by a
 * page that has already read them (the Social page's review drawer, with
 * lib/social/actions.ts setPinterestBoard), else asked for here.
 */
export type BoardSource = { boards: string[]; current: string | null; save: (board: string) => Promise<{ ok: boolean }> };

/**
 * The board the Pins go to, from the connected account's boards (as the
 * social accounts dialog lists them), saved on the account as soon as it is
 * chosen - so the window remembers it for the next Pin.
 */
export function PinBoardPicker(props: { websiteId: string; canEdit: boolean; copy: SocialFormatsCopy; onBoard?: (board: string) => void; source?: BoardSource }) {
  const { copy, websiteId, source } = props;
  const id = useId();
  const [state, setState] = useState<{ loading: boolean; boards: string[]; board: string }>(
    source ? { loading: false, boards: source.boards, board: source.current ?? "" } : { loading: true, boards: [], board: "" },
  );
  const [pending, start] = useTransition();
  const given = Boolean(source);
  useEffect(() => {
    if (given) return;
    let live = true;
    videoPinterestBoards(websiteId)
      .then((result) => {
        if (!live) return;
        if (result.ok) setState({ loading: false, boards: result.data.boards, board: result.data.current ?? "" });
        else setState((old) => ({ ...old, loading: false }));
      })
      .catch(() => live && setState((old) => ({ ...old, loading: false })));
    return () => {
      live = false;
    };
  }, [websiteId, given]);

  function choose(board: string) {
    const before = state.board;
    setState((old) => ({ ...old, board }));
    start(async () => {
      const result = await (source ? source.save(board) : chooseVideoPinterestBoard(websiteId, board)).catch(() => null);
      if (result?.ok) {
        toast.success(copy.board.saved, IN_WINDOW);
        props.onBoard?.(board);
      } else {
        setState((old) => ({ ...old, board: before }));
        toast.error(formatsErrorText(copy, result, copy.board.failed), IN_WINDOW);
      }
    });
  }

  // The board in use stays in the list even when bundle.social could not list it.
  const options = state.board && !state.boards.includes(state.board) ? [state.board, ...state.boards] : state.boards;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {copy.board.label}
      </label>
      {state.loading ? (
        <p id={id} className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          {copy.board.loading}
        </p>
      ) : options.length === 0 ? (
        <p id={id} className="text-xs text-amber-700 dark:text-amber-400">
          {copy.board.none}
        </p>
      ) : (
        <NativeLikeSelect id={id} value={state.board} placeholder="—" onChange={(event) => choose(event.target.value)} disabled={!props.canEdit || pending}>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </NativeLikeSelect>
      )}
      <p className="text-xs text-muted-foreground">{copy.board.help}</p>
    </div>
  );
}

/**
 * The board for a customer who has not connected Pinterest (Daniel,
 * 2026-12-16): its name, typed once and remembered for the website, for the
 * reminder beside the Open button. RepGet cannot list the boards without a
 * connected account, nor choose one on Pinterest's page.
 */
export function PinBoardField(props: {
  value: string | null;
  canEdit: boolean;
  copy: SocialFormatsCopy;
  ready: SocialReadyCopy;
  save: (board: string) => Promise<{ ok: boolean; error?: string }>;
  onBoard?: (board: string | null) => void;
}) {
  const { copy, ready } = props;
  const id = useId();
  const [text, setText] = useState(props.value ?? "");
  const [saved, setSaved] = useState(props.value ?? "");
  const [pending, start] = useTransition();
  function keep() {
    const name = text.replace(/\s+/g, " ").trim();
    setText(name);
    if (!props.canEdit || name === saved) return;
    const before = saved;
    setSaved(name);
    props.onBoard?.(name || null);
    start(async () => {
      const result = await props.save(name).catch(() => null);
      if (result?.ok) return void toast.success(name ? copy.board.saved : ready.board.cleared, IN_WINDOW);
      setSaved(before);
      props.onBoard?.(before || null);
      toast.error(formatsErrorText(copy, result, copy.board.failed), IN_WINDOW);
    });
  }
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {copy.board.label}
      </label>
      <Input
        id={id}
        value={text}
        maxLength={BOARD_NAME_MAX}
        placeholder={ready.board.typedPlaceholder}
        disabled={!props.canEdit}
        aria-busy={pending || undefined}
        aria-describedby={`${id}-help`}
        autoComplete="off"
        onChange={(event) => setText(event.target.value)}
        onBlur={keep}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {ready.board.typedHelp}
      </p>
    </div>
  );
}

/** Beside the button that opens Pinterest: which board to choose there - Pinterest's page cannot be told. */
export function BoardReminder({ board, ready, className }: { board: string | null; ready: SocialReadyCopy; className?: string }) {
  return (
    <p role="note" className={`flex items-center gap-1.5 text-sm font-medium break-words ${className ?? ""}`}>
      <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span>{board ? format(ready.board.remind, { board }) : ready.board.remindNone}</span>
    </p>
  );
}

/**
 * The slideshow Short for posting slides to YouTube by hand: made on the
 * first press (about a minute on the render machine), then downloaded.
 */
export function SlideshowDownload(props: { websiteId: string; ideaId: string; title: string; url: string | null; canEdit: boolean; copy: SocialFormatsCopy }) {
  const { copy } = props;
  const [url, setUrl] = useState(props.url);
  const [pending, start] = useTransition();
  function make() {
    start(async () => {
      const result = await makeVideoSlideshow(props.websiteId, props.ideaId).catch(() => null);
      if (result?.ok) setUrl(result.data.url);
      else toast.error(formatsErrorText(copy, result, copy.slideshow.failed), IN_WINDOW);
    });
  }
  return (
    <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Film className="size-4 text-primary" aria-hidden="true" />
        {copy.slideshow.title}
      </p>
      <p className="text-xs text-muted-foreground">{format(copy.slideshow.body, { seconds: String(SLIDESHOW.secondsPerSlide) })}</p>
      {url ? (
        <Button asChild size="sm" variant="outline">
          <a href={downloadUrl(url, props.title)} download target="_blank" rel="noreferrer">
            <Download aria-hidden="true" />
            {copy.slideshow.download}
          </a>
        </Button>
      ) : props.canEdit ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={make}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Film aria-hidden="true" />}
          {pending ? copy.slideshow.making : copy.slideshow.make}
        </Button>
      ) : null}
    </div>
  );
}

/** How slides go to a platform, in words, or null where nothing needs saying (one plain carousel post). */
export function slidesNote(platform: string, count: number, copy: SocialFormatsCopy): string | null {
  if (!(platform in CAPABILITIES)) return null;
  const spec = CAPABILITIES[platform as CapabilityPlatform].slides;
  if (!spec) return null;
  switch (platform) {
    case "x":
      return count > spec.perPost ? copy.slides.x : null;
    case "bluesky":
      return count > spec.perPost ? format(copy.slides.bluesky, { count: String(count) }) : null;
    case "pinterest":
      return count > spec.perPost ? format(copy.slides.pinterest, { count: String(count) }) : null;
    case "threads":
      return copy.slides.threads;
    case "linkedin":
      return copy.slides.linkedin;
    case "youtube":
      return copy.slides.youtube;
    default:
      return null;
  }
}
