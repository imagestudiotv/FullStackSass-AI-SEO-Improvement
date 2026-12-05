"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { preparePostVideoAction, publishFeedPostAction, updateFeedPostAction } from "@/lib/club/feed-actions";
import {
  BACKGROUND_SWATCHES,
  backgroundCss,
  BACKGROUND_TEXT_MAX,
  isBackgroundKey,
  mediaProblem,
  POLL_TEXT_MAX,
  pollDraftValid,
  textLimit,
  type ComposeMode,
} from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";
import { Modal } from "./modal";

/**
 * The composer modal (design composeModal): an identity row, the text, and
 * four tools in the footer - Photo, Video, Post with background, Poll - that
 * switch the mode inside the modal and keep the draft (makeDraft /
 * saveComposerFields). Limits 3,000 / 500 with a background / 300 for a
 * poll; one photo (2 MB) or one video (50 MB), uploaded as soon as chosen.
 * A visitor writes too: "Join to post" keeps the draft in this browser and
 * opens the join prompt; back from sign-up or sign-in with ?compose=1 the
 * draft is restored. The same modal edits a post ("Edit post" / "Save").
 */

export type ComposeAuthor = { id: string; name: string; handle: string; logoUrl: string | null };

export type ComposeDraft = {
  /** Set when editing. */
  id?: string;
  mode: ComposeMode;
  text: string;
  /** A palette key, "" for plain. */
  background: string;
  imageUrl: string | null;
  videoUrl: string | null;
  videoName: string | null;
  pollOptions: string[];
};

export const EMPTY_DRAFT: ComposeDraft = { mode: "normal", text: "", background: "", imageUrl: null, videoUrl: null, videoName: null, pollOptions: ["", ""] };

/** A visitor's draft waits here while they join or sign in (text, mode, background, poll; not media). */
export const DRAFT_KEY = "rgn-compose-draft";

export function readSavedDraft(): ComposeDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ComposeDraft>;
    const mode: ComposeMode = value.mode === "poll" || value.mode === "background" ? value.mode : "normal";
    return {
      ...EMPTY_DRAFT,
      mode,
      text: String(value.text ?? "").slice(0, textLimit(mode)),
      background: isBackgroundKey(value.background) ? value.background : "",
      pollOptions: Array.isArray(value.pollOptions) && value.pollOptions.length >= 2 ? value.pollOptions.slice(0, 6).map((option) => String(option).slice(0, 100)) : ["", ""],
    };
  } catch {
    return null;
  }
}

function saveDraft(draft: ComposeDraft) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ mode: draft.mode, text: draft.text, background: draft.background, pollOptions: draft.pollOptions }));
  } catch {
    // Private mode or full storage: the draft is simply not kept.
  }
}

export function clearSavedDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}

type Media = { kind: "photo" | "video"; file: File };

export function ComposeModal({
  locale,
  author,
  visitor,
  initial,
  initialMedia,
  join,
  onClose,
  onDone,
}: {
  locale: Locale;
  /** The acting profile; null for a visitor or a member without a profile. */
  author: ComposeAuthor | null;
  visitor: boolean;
  initial: ComposeDraft;
  /** A file chosen from the starter bar's Photo / Video before the modal opened. */
  initialMedia?: Media | null;
  /** Where a visitor joins or signs in (both come back with ?compose=1). */
  join: { signUp: string; signIn: string };
  onClose: () => void;
  /** After a publish or a save. */
  onDone: (result: { published: boolean }) => void;
}) {
  const copy = FEED_COPY[locale].composer;
  const [draft, setDraft] = useState<ComposeDraft>(initial);
  const [preview, setPreview] = useState<string | null>(initial.imageUrl ?? initial.videoUrl);
  const [uploading, setUploading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pending, start] = useTransition();
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const upload = useRef(0);
  const editing = Boolean(draft.id);
  const poll = draft.mode === "poll";
  const bg = draft.mode === "background";
  const compact = poll || bg;
  const limit = textLimit(draft.mode);
  const title = editing ? copy.editPost : copy.createPost;

  // Body scroll locked and Escape closes, as the design's modal.
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);

  const update = (change: Partial<ComposeDraft>) => setDraft((current) => ({ ...current, ...change }));

  const chooseMedia = async (kind: "photo" | "video", file: File | null | undefined) => {
    if (!file) return;
    const problem = mediaProblem(kind, file);
    if (problem) {
      toast.error(problem === "photo" ? copy.photoInvalid : problem === "video_size" ? copy.videoSize : copy.videoInvalid);
      return;
    }
    const ticket = ++upload.current;
    // Choosing a photo or video leaves the background and poll modes and replaces any other media.
    setDraft((current) => ({ ...current, mode: "normal", background: "", imageUrl: null, videoUrl: null, videoName: kind === "video" ? file.name : null }));
    if (kind === "photo") {
      const reader = new FileReader();
      reader.onload = () => {
        if (upload.current === ticket) setPreview(String(reader.result));
      };
      reader.onerror = () => toast.error(copy.photoRead);
      reader.readAsDataURL(file);
    } else setPreview(URL.createObjectURL(file));
    // A visitor's media stays a preview: there is no account to store it under yet.
    if (visitor || !author) return;
    setUploading(true);
    try {
      let url: string | null = null;
      if (kind === "photo") {
        const form = new FormData();
        form.set("file", file);
        form.set("as", author.id);
        const response = await fetch("/api/network/post-image", { method: "POST", body: form });
        const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!response.ok || !result.url) throw new Error(result.error ?? "generic");
        url = result.url;
      } else {
        const prepared = await preparePostVideoAction({ type: file.type, size: file.size }, author.id);
        if (!prepared.ok) throw new Error(prepared.error);
        const sent = await fetch(prepared.signedUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
        if (!sent.ok) throw new Error("generic");
        url = prepared.publicUrl;
      }
      if (upload.current !== ticket) return;
      setDraft((current) => (kind === "photo" ? { ...current, imageUrl: url } : { ...current, videoUrl: url }));
    } catch (error) {
      if (upload.current !== ticket) return;
      const code = error instanceof Error ? error.message : "generic";
      toast.error(code === "not_configured" ? copy.uploadUnavailable : code === "photo" ? copy.photoInvalid : code === "video_size" ? copy.videoSize : code === "video" ? copy.videoInvalid : copy.uploadFailed);
      setPreview(null);
      setDraft((current) => ({ ...current, imageUrl: null, videoUrl: null, videoName: null }));
    } finally {
      if (upload.current === ticket) setUploading(false);
    }
  };

  // A file picked from the starter bar before the modal opened.
  const first = useRef(initialMedia);
  useEffect(() => {
    const media = first.current;
    first.current = null;
    if (media) void chooseMedia(media.kind, media.file);
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeMedia = () => {
    upload.current++;
    setUploading(false);
    setPreview(null);
    update({ imageUrl: null, videoUrl: null, videoName: null });
  };

  // design compose-toggle-background / compose-toggle-poll: either clears the media and trims the text to its limit.
  const toggleMode = (mode: "background" | "poll") => {
    const next: ComposeMode = draft.mode === mode ? "normal" : mode;
    if (next !== "normal") {
      upload.current++;
      setUploading(false);
      setPreview(null);
    }
    update({
      mode: next,
      background: "",
      text: next === "poll" ? draft.text.slice(0, POLL_TEXT_MAX) : next === "background" ? draft.text.slice(0, BACKGROUND_TEXT_MAX) : draft.text,
      ...(next !== "normal" ? { imageUrl: null, videoUrl: null, videoName: null } : {}),
    });
  };

  const hasMedia = Boolean(preview || draft.imageUrl || draft.videoUrl);
  const isVideo = Boolean(draft.videoName || draft.videoUrl);
  const ready = poll ? pollDraftValid(draft.text, draft.pollOptions) : draft.text.trim().length > 0 || hasMedia;

  const submit = () => {
    if (visitor) {
      saveDraft(draft);
      setJoining(true);
      return;
    }
    start(async () => {
      const input = {
        mode: draft.mode,
        body: draft.text,
        background: bg ? draft.background || null : null,
        imageUrl: draft.imageUrl,
        videoUrl: draft.videoUrl,
        videoName: draft.videoName,
        pollOptions: draft.pollOptions,
        asProfileId: author?.id ?? null,
      };
      const result = draft.id ? await updateFeedPostAction(draft.id, input) : await publishFeedPostAction(input);
      if (!result.ok) {
        if (result.error === "signin") {
          saveDraft(draft);
          setJoining(true);
          return;
        }
        toast.error(copy.errors[result.error] ?? copy.errors.generic);
        return;
      }
      clearSavedDraft();
      toast.success(draft.id ? copy.updated : copy.published);
      onDone({ published: !draft.id });
    });
  };

  if (joining) {
    return (
      <Modal title={copy.joinTitle} closeLabel={copy.close} onClose={onClose}>
        <p className="sub">{copy.joinBody}</p>
        <div className="stack" style={{ marginTop: 18 }}>
          <a className="btn primary full" href={join.signUp}>
            {copy.joinFree}
          </a>
          <a className="btn full" href={join.signIn}>
            {copy.signIn}
          </a>
        </div>
      </Modal>
    );
  }

  const identity = (
    <div className="social-identity">
      {author && !visitor ? (
        <Avatar name={author.name} handle={author.handle} logoUrl={author.logoUrl} round />
      ) : (
        <span className="avatar guest-avatar round">
          <Icon name="user" />
        </span>
      )}
      <div>
        <div className="social-name">{author && !visitor ? author.name : copy.yourProfile}</div>
      </div>
    </div>
  );
  const closeButton = (
    <button className="social-close" type="button" aria-label={copy.close} onClick={onClose}>
      <ComposerIcon name="close" />
    </button>
  );
  const css = backgroundCss(draft.background);

  return (
    <div className="overlay social-overlay" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal social-modal ${compact ? "background-mode" : "standard-mode"} ${poll ? "poll-mode" : ""}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        {compact ? (
          <div className="social-modal-header">
            <h2>{title}</h2>
            {closeButton}
          </div>
        ) : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !uploading && !pending) submit();
          }}
        >
          <div className="social-editor-scroll">
            <div className="social-author-row">
              {identity}
              {compact ? null : closeButton}
            </div>
            {poll ? (
              <div className="poll-editor">
                <input
                  name="text"
                  type="text"
                  maxLength={POLL_TEXT_MAX}
                  value={draft.text}
                  placeholder={copy.pollQuestion}
                  aria-label={copy.pollQuestion}
                  autoComplete="off"
                  autoFocus
                  onChange={(event) => update({ text: event.target.value })}
                />
                <div className="poll-editor-options">
                  {draft.pollOptions.map((option, index) => (
                    <div className="poll-option-row" key={index}>
                      <input
                        type="text"
                        maxLength={100}
                        value={option}
                        placeholder={format(copy.pollOption, { n: index + 1 })}
                        aria-label={format(copy.pollOption, { n: index + 1 })}
                        autoComplete="off"
                        onChange={(event) => update({ pollOptions: draft.pollOptions.map((value, i) => (i === index ? event.target.value : value)) })}
                      />
                      {index >= 2 ? (
                        <button type="button" className="poll-remove" aria-label={format(copy.pollRemove, { n: index + 1 })} onClick={() => update({ pollOptions: draft.pollOptions.filter((_, i) => i !== index) })}>
                          <ComposerIcon name="close" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {draft.pollOptions.length < 6 ? (
                  <button className="poll-add" type="button" onClick={() => update({ pollOptions: [...draft.pollOptions, ""] })}>
                    <ComposerIcon name="more" /> {copy.pollAdd}
                  </button>
                ) : null}
                <div className="poll-privacy">{copy.pollNote}</div>
              </div>
            ) : (
              <>
                {bg ? (
                  <div className="social-swatches" role="group" aria-label={copy.backgroundColors}>
                    {BACKGROUND_SWATCHES.map((key, index) => {
                      const chosen = draft.background === key;
                      return (
                        <button
                          key={key || "plain"}
                          type="button"
                          className={`social-swatch ${chosen ? "chosen" : ""} ${key ? "" : "plain"}`.replace(/\s+/g, " ").trim()}
                          style={{ background: backgroundCss(key) ?? "#f4f6f7" }}
                          aria-label={key ? format(copy.backgroundN, { n: index }) : copy.plainBackground}
                          aria-pressed={chosen}
                          onClick={() => update({ background: key })}
                        >
                          {chosen ? <ComposerIcon name="check" /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                <div className={`social-writing ${css ? "styled" : ""}`.trim()} style={css ? { background: css } : undefined}>
                  <textarea
                    name="text"
                    placeholder={bg ? copy.placeholderBackground : copy.placeholder}
                    maxLength={limit}
                    aria-label={copy.postText}
                    value={draft.text}
                    autoFocus
                    onChange={(event) => update({ text: event.target.value })}
                  />
                </div>
                {preview && !isVideo ? (
                  <div className="social-attachment">
                    {/* The member's own photo, a data: preview or our stored WebP. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt={copy.selectedPhoto} />
                    <button className="attachment-remove" type="button" aria-label={copy.removePhoto} onClick={removeMedia}>
                      <ComposerIcon name="close" />
                    </button>
                  </div>
                ) : null}
                {isVideo ? (
                  <div className="social-attachment">
                    {preview ? (
                      <video controls playsInline preload="metadata" src={preview} />
                    ) : (
                      <div className="video-placeholder mini">
                        <ComposerIcon name="video" /> {draft.videoName}
                      </div>
                    )}
                    <button className="attachment-remove" type="button" aria-label={copy.removeVideo} onClick={removeMedia}>
                      <ComposerIcon name="close" />
                    </button>
                    {draft.videoName ? <div className="attachment-name">{draft.videoName}</div> : null}
                  </div>
                ) : null}
              </>
            )}
            <input ref={photoInput} type="file" accept="image/*" hidden onChange={(event) => void chooseMedia("photo", event.target.files?.[0]).finally(() => (event.target.value = ""))} />
            <input ref={videoInput} type="file" accept="video/*" hidden onChange={(event) => void chooseMedia("video", event.target.files?.[0]).finally(() => (event.target.value = ""))} />
          </div>
          <div className="social-modal-footer">
            <div className="social-modal-tools">
              <button type="button" className="social-tool" title={copy.addPhoto} aria-label={copy.addPhoto} onClick={() => photoInput.current?.click()}>
                <ComposerIcon name="photo" />
              </button>
              <button type="button" className="social-tool" title={copy.addVideo} aria-label={copy.addVideo} onClick={() => videoInput.current?.click()}>
                <ComposerIcon name="video" />
              </button>
              <button type="button" className={`social-tool ${bg ? "selected" : ""}`.trim()} title={copy.background} aria-label={copy.background} aria-pressed={bg} onClick={() => toggleMode("background")}>
                <ComposerIcon name="background" />
              </button>
              <button type="button" className={`social-tool ${poll ? "selected" : ""}`.trim()} title={copy.createPoll} aria-label={copy.createPoll} aria-pressed={poll} onClick={() => toggleMode("poll")}>
                <ComposerIcon name="poll" />
              </button>
            </div>
            <div className="social-publish-row">
              <span className="social-counter">
                {draft.text.length}/{limit}
              </span>
              {visitor ? <span className="social-guest-note">{copy.guestNote}</span> : null}
              <button type="submit" className="social-submit" disabled={!ready || uploading || pending}>
                {uploading ? copy.uploading : visitor ? copy.joinToPost : editing ? copy.save : copy.post}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
