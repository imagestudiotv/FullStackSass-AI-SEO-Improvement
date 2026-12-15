"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { feedPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { ComposeModal, EMPTY_DRAFT, readSavedDraft, type ComposeAuthor, type ComposeDraft, type Media } from "./compose-modal";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";

import "./composer-phone.css";

/**
 * "Start a post" (design composer, .composer-social): the avatar (a guest
 * avatar for a visitor), the starter, and the four tools - Photo, Video,
 * Post with background, Poll - each opening the composer modal in its mode
 * (Photo and Video pick the file first). ?compose=1 opens it on arrival,
 * with a visitor's saved draft. After publishing, the feed shows Latest
 * from the top so the new post is first. On phones the four tools stay on
 * one row, icon over label (composer-phone.css).
 */
export function Composer({
  locale,
  author,
  visitor,
  autoOpen = false,
  join,
  hidden = null,
}: {
  locale: Locale;
  author: ComposeAuthor | null;
  visitor: boolean;
  /** ?compose=1 (feed-page.tsx). */
  autoOpen?: boolean;
  /** Where a visitor joins or signs in to publish (both come back with ?compose=1). */
  join: { signUp: string; signIn: string };
  /**
   * The acting profile is hidden (15 Dec 2026): it cannot post, so the composer says so up front and
   * its tools do not open (a member uploaded ten photos and typed before Post said no).
   */
  hidden?: { text: string; action: string; href: string } | null;
}) {
  const copy = FEED_COPY[locale].composer;
  const router = useRouter();
  const [open, setOpen] = useState<{ draft: ComposeDraft; media: Media | null; key: number } | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLInputElement>(null);

  const hiddenText = hidden?.text ?? null;
  const begin = useCallback(
    (draft: Partial<ComposeDraft> = {}, media: Media | null = null) => {
      if (hiddenText) {
        toast.error(hiddenText);
        return;
      }
      setOpen({ draft: { ...EMPTY_DRAFT, ...draft }, media, key: Date.now() });
    },
    [hiddenText],
  );
  /** Photo and Video pick their files first - not for a hidden profile, which cannot post them. */
  const pick = (input: React.RefObject<HTMLInputElement | null>) => (hiddenText ? begin() : input.current?.click());

  // ?compose=1: open once, with the draft a visitor left before joining; then drop the parameter.
  useEffect(() => {
    if (!autoOpen) return;
    const saved = readSavedDraft();
    const timer = window.setTimeout(() => begin(saved ?? {}), 0);
    const url = new URL(window.location.href);
    url.searchParams.delete("compose");
    window.history.replaceState(window.history.state, "", url.toString());
    return () => window.clearTimeout(timer);
  }, [autoOpen, begin]);

  const close = useCallback(() => setOpen(null), []);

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
        <button type="button" className="compose-input compose-starter" onClick={() => begin()}>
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
        <button type="button" className="compose-tool" onClick={() => pick(photo)}>
          <ComposerIcon name="photo" />
          <span>{copy.photo}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => pick(video)}>
          <ComposerIcon name="video" />
          <span>{copy.video}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => begin({ mode: "background" })}>
          <ComposerIcon name="background" />
          <span>{copy.background}</span>
        </button>
        <button type="button" className="compose-tool" onClick={() => begin({ mode: "poll" })}>
          <ComposerIcon name="poll" />
          <span>{copy.poll}</span>
        </button>
        <input
          ref={photo}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            // Several at once (12 Dec 2026); the modal keeps as many as a post may have.
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) begin({}, { kind: "photo", files });
          }}
        />
        <input
          ref={video}
          type="file"
          accept="video/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) begin({}, { kind: "video", files: [file] });
          }}
        />
      </div>
      {open ? (
        <ComposeModal
          key={open.key}
          locale={locale}
          author={author}
          visitor={visitor}
          initial={open.draft}
          initialMedia={open.media}
          join={join}
          onClose={close}
          onDone={() => {
            setOpen(null);
            // design: switch to Latest and go to the top, so the new post is first.
            router.push(feedPath(locale, { sort: "latest" }), { scroll: true });
            router.refresh();
            window.scrollTo({ top: 0 });
          }}
        />
      ) : null}
    </div>
  );
}
