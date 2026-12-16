"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { isComposeFormat, newStart, type ComposeFormat, type ComposeStart } from "@/lib/club/compose-fields";
import { feedPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { ComposeModal, readSavedDraft, type ComposeAuthor, type KeptDraft } from "./compose-modal";
import { COMPOSE_EVENT } from "./compose-open";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";

import "./composer-phone.css";

/** The feed's address that shows a new post of this format first: its own filter when it has one. */
function feedAfter(locale: Locale, format: ComposeFormat): string {
  return feedPath(locale, { filter: format === "opportunity" || format === "growth" || format === "poll" ? format : undefined, sort: "latest" });
}

/**
 * "Start a post" (design .composer): the avatar (a guest avatar for a
 * visitor), the starter, and the four tools - Photo, Video, Post with
 * background, Poll - each opening the post window in its format; so do the
 * page's other buttons (compose-open.tsx). ?compose=1 opens it on arrival
 * with a visitor's saved draft, ?compose=<format> in that format. After
 * publishing, the feed shows Latest from the top so the new post is first.
 * On phones the four tools stay on one row, icon over label
 * (composer-phone.css). On Business Opportunities only the window is there
 * (`panel` false).
 */
export function Composer({
  locale,
  author,
  visitor,
  autoOpen = false,
  openFormat = null,
  join,
  hidden = null,
  panel = true,
  afterHref = null,
}: {
  locale: Locale;
  author: ComposeAuthor | null;
  visitor: boolean;
  /** ?compose=1 (feed-page.tsx). */
  autoOpen?: boolean;
  /** ?compose=<format>. */
  openFormat?: ComposeFormat | null;
  /** Where a visitor joins or signs in to publish (both come back with ?compose=1). */
  join: { signUp: string; signIn: string };
  /**
   * The acting profile is hidden (15 Dec 2026): it cannot post, so the composer says so up front and
   * its tools do not open (a member uploaded ten photos and typed before Post said no).
   */
  hidden?: { text: string; action: string; href: string } | null;
  /** False: no "Start a post" panel, only the window. */
  panel?: boolean;
  /** Where a published post leads; the feed when left out. */
  afterHref?: string | null;
}) {
  const copy = FEED_COPY[locale].composer;
  const router = useRouter();
  const [open, setOpen] = useState<{ start: ComposeStart; key: number } | null>(null);
  // What was typed in a window that was closed without publishing.
  const kept = useRef<KeptDraft | null>(null);

  const hiddenText = hidden?.text ?? null;
  const begin = useCallback(
    (format: ComposeFormat, draft?: KeptDraft | null) => {
      if (hiddenText) {
        toast.error(hiddenText);
        return;
      }
      const start = newStart(format, (draft ?? kept.current)?.drafts);
      // "Post an opportunity" asks only for the opportunity (design openComposer `direct`).
      setOpen({ start: format === "opportunity" ? { ...start, formats: ["opportunity"] } : start, key: Date.now() });
    },
    [hiddenText],
  );

  // ?compose=…: open once, with the draft a visitor left before joining; then drop the parameter.
  useEffect(() => {
    if (!autoOpen && !openFormat) return;
    const saved = openFormat ? null : readSavedDraft();
    const timer = window.setTimeout(() => begin(openFormat ?? saved?.format ?? "post", saved), 0);
    const url = new URL(window.location.href);
    url.searchParams.delete("compose");
    window.history.replaceState(window.history.state, "", url.toString());
    return () => window.clearTimeout(timer);
  }, [autoOpen, openFormat, begin]);

  // The page's other buttons (compose-open.tsx).
  useEffect(() => {
    const onOpen = (event: Event) => {
      const format = (event as CustomEvent<unknown>).detail;
      if (!isComposeFormat(format)) return;
      event.preventDefault();
      begin(format);
    };
    window.addEventListener(COMPOSE_EVENT, onOpen);
    return () => window.removeEventListener(COMPOSE_EVENT, onOpen);
  }, [begin]);

  const close = useCallback((draft: KeptDraft | null) => {
    kept.current = draft;
    setOpen(null);
  }, []);

  const compose = open ? (
    <ComposeModal
      key={open.key}
      locale={locale}
      author={author}
      visitor={visitor}
      initial={open.start}
      join={join}
      onClose={close}
      onDone={({ format }) => {
        close(null);
        // design: switch to Latest and go to the top, so the new post is first.
        router.push(afterHref ?? feedAfter(locale, format), { scroll: true });
        router.refresh();
        window.scrollTo({ top: 0 });
      }}
    />
  ) : null;
  if (!panel) return compose;

  return (
    <div className="panel composer composer-social">
      <div className="composer-top">
        {author && !visitor ? (
          <Avatar name={author.name} handle={author.handle} logoUrl={author.logoUrl} round />
        ) : (
          <span className="avatar guest-avatar round">
            <Icon name="user" />
          </span>
        )}
        <button type="button" className="compose-input compose-starter" onClick={() => begin("post")}>
          {copy.startPost}
        </button>
      </div>
      {hidden ? (
        <div className="notice composer-hidden-note" role="status" style={{ marginTop: 12 }}>
          <Icon name="hide" />
          <span>
            {hidden.text}{" "}
            <Link className="textlink" href={hidden.href}>
              {hidden.action}
            </Link>
          </span>
        </div>
      ) : null}
      <div className="compose-actions modern">
        <button type="button" className="compose-tool" onClick={() => begin("photo")}>
          <ComposerIcon name="photo" />
          <span>{copy.photo}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => begin("video")}>
          <ComposerIcon name="video" />
          <span>{copy.video}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => begin("background")}>
          <ComposerIcon name="background" />
          <span>{copy.background}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => begin("poll")}>
          <ComposerIcon name="poll" />
          <span>{copy.poll}</span>
        </button>
      </div>
      {compose}
    </div>
  );
}
