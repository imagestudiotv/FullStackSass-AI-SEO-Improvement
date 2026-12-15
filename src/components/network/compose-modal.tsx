"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { postImageLimitAction, preparePostVideoAction, publishFeedPostAction, updateFeedPostAction } from "@/lib/club/feed-actions";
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
  type PostImage,
} from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { format } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { droppedPhotos, PhotoTray, tooManyPhotos, usePhotoDraft, type PhotoProblem } from "./compose-photos";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";
import { Modal } from "./modal";

/**
 * The composer modal (design composeModal): an identity row, the text, and
 * four tools in the footer - Photo, Video, Post with background, Poll - that
 * switch the mode inside the modal and keep the draft (makeDraft /
 * saveComposerFields). Limits 3,000 / 500 with a background / 300 for a
 * poll; photos (up to 10 since 12 Dec 2026 with Admin's switch on, each up
 * to 20 MB, shrunk in the browser - compose-photos.tsx) or one video
 * (50 MB), uploaded as soon as chosen; photos can also be dropped on it.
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
  /** The photos in order (12 Dec 2026); a post from before has only imageUrl. */
  images?: PostImage[];
  videoUrl: string | null;
  videoName: string | null;
  pollOptions: string[];
};

export const EMPTY_DRAFT: ComposeDraft = { mode: "normal", text: "", background: "", imageUrl: null, images: [], videoUrl: null, videoName: null, pollOptions: ["", ""] };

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

/** Files chosen from the starter bar's Photo (one or more) or Video before the modal opened. */
export type Media = { kind: "photo" | "video"; files: File[] };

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
  const photoCopy = DEC12_NETWORK_COPY[locale].photos;
  const [draft, setDraft] = useState<ComposeDraft>(initial);
  // The video's preview (photos keep theirs in the photo tray).
  const [preview, setPreview] = useState<string | null>(initial.videoUrl);
  const [maxImages, setMaxImages] = useState(Math.max(1, initial.images?.length ?? (initial.imageUrl ? 1 : 0)));
  // How many photos may be added (the switch's limit): an edited post can hold more (made while the switch was on) but gains none past it.
  const [addLimit, setAddLimit] = useState(maxImages);
  const [dropping, setDropping] = useState(false);
  const maxImagesRef = useRef(addLimit);
  useEffect(() => {
    maxImagesRef.current = addLimit;
  }, [addLimit]);
  const problem = useCallback(
    // "tooMany" names the limit the files were checked against: the starter bar's photos are added as the
    // switch's limit arrives, before addLimit (and this ref) catch up - the toast said "up to 1 photos" (15 Dec).
    (kind: PhotoProblem, max?: number) =>
      toast.error(
        kind === "tooMany"
          ? tooManyPhotos(photoCopy.tooMany, max ?? maxImagesRef.current)
          : kind === "invalid"
            ? photoCopy.invalid
            : kind === "unreadable"
              ? photoCopy.unreadable
              : kind === "not_configured"
                ? copy.uploadUnavailable
                : copy.uploadFailed,
      ),
    [photoCopy, copy],
  );
  const photos = usePhotoDraft({
    initial: initial.images?.length ? initial.images : initial.imageUrl ? [{ url: initial.imageUrl, thumbUrl: null, width: null, height: null, alt: null }] : [],
    max: maxImages,
    uploadAs: visitor || !author ? null : author.id,
    onProblem: problem,
  });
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

  /** Photos chosen or dropped: they leave the background and poll modes and replace a video (photos OR one video). */
  const choosePhotos = (files: File[], limit: number = addLimit) => {
    if (files.length === 0) return;
    if (draft.videoUrl || draft.videoName || preview) {
      upload.current++;
      setUploading(false);
      setPreview(null);
    }
    setDraft((current) => ({ ...current, mode: "normal", background: "", videoUrl: null, videoName: null }));
    photos.add(files, limit);
  };

  const chooseVideo = async (file: File | null | undefined) => {
    if (!file) return;
    const problem = mediaProblem("video", file);
    if (problem) {
      toast.error(problem === "video_size" ? copy.videoSize : copy.videoInvalid);
      return;
    }
    const ticket = ++upload.current;
    // Choosing a video leaves the background and poll modes and replaces the photos.
    photos.clear();
    setDraft((current) => ({ ...current, mode: "normal", background: "", imageUrl: null, images: [], videoUrl: null, videoName: file.name }));
    setPreview(URL.createObjectURL(file));
    // A visitor's media stays a preview: there is no account to store it under yet.
    if (visitor || !author) return;
    setUploading(true);
    try {
      const prepared = await preparePostVideoAction({ type: file.type, size: file.size }, author.id);
      if (!prepared.ok) throw new Error(prepared.error);
      const sent = await fetch(prepared.signedUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
      if (!sent.ok) throw new Error("generic");
      if (upload.current !== ticket) return;
      setDraft((current) => ({ ...current, videoUrl: prepared.publicUrl }));
    } catch (error) {
      if (upload.current !== ticket) return;
      const code = error instanceof Error ? error.message : "generic";
      toast.error(code === "not_configured" ? copy.uploadUnavailable : code === "video_size" ? copy.videoSize : code === "video" ? copy.videoInvalid : copy.uploadFailed);
      setPreview(null);
      setDraft((current) => ({ ...current, videoUrl: null, videoName: null }));
    } finally {
      if (upload.current === ticket) setUploading(false);
    }
  };

  // How many photos a post may have now (Admin's switch), then the files picked from the starter bar before the modal opened.
  const first = useRef(initialMedia);
  useEffect(() => {
    let live = true;
    void postImageLimitAction()
      .catch(() => 1)
      .then((limit) => {
        if (!live) return;
        const max = Math.max(limit, photos.tiles.length, 1);
        setMaxImages(max);
        setAddLimit(Math.max(1, limit));
        maxImagesRef.current = Math.max(1, limit);
        const media = first.current;
        first.current = null;
        if (media?.kind === "photo") choosePhotos(media.files, Math.max(1, limit));
        else if (media?.kind === "video") void chooseVideo(media.files[0]);
      });
    return () => {
      live = false;
    };
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeVideo = () => {
    upload.current++;
    setUploading(false);
    setPreview(null);
    update({ videoUrl: null, videoName: null });
  };

  // design compose-toggle-background / compose-toggle-poll: either clears the media and trims the text to its limit.
  const toggleMode = (mode: "background" | "poll") => {
    const next: ComposeMode = draft.mode === mode ? "normal" : mode;
    if (next !== "normal") {
      upload.current++;
      setUploading(false);
      setPreview(null);
      photos.clear();
    }
    update({
      mode: next,
      background: "",
      text: next === "poll" ? draft.text.slice(0, POLL_TEXT_MAX) : next === "background" ? draft.text.slice(0, BACKGROUND_TEXT_MAX) : draft.text,
      ...(next !== "normal" ? { imageUrl: null, images: [], videoUrl: null, videoName: null } : {}),
    });
  };

  const isVideo = Boolean(draft.videoName || draft.videoUrl);
  const hasMedia = Boolean((isVideo && (preview || draft.videoUrl)) || photos.tiles.length > 0);
  const busy = uploading || photos.busy;
  const ready = (poll ? pollDraftValid(draft.text, draft.pollOptions) : draft.text.trim().length > 0 || hasMedia) && !photos.failed;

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
        imageUrl: photos.images[0]?.url ?? null,
        images: draft.mode === "normal" && !isVideo ? photos.images : [],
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
          className={dropping ? "rgn-dropping" : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !busy && !pending) submit();
          }}
          onDragOver={(event) => {
            if (poll || !event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            setDropping(true);
          }}
          onDragLeave={(event) => {
            if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
            setDropping(false);
          }}
          onDrop={(event) => {
            const files = droppedPhotos(event);
            setDropping(false);
            if (files.length === 0) return;
            event.preventDefault();
            choosePhotos(files);
          }}
        >
          {dropping ? (
            <div className="rgn-drop-hint" aria-hidden="true">
              <ComposerIcon name="photo" /> {photoCopy.drop}
            </div>
          ) : null}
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
                {!isVideo ? <PhotoTray draft={photos} max={maxImages} copy={photoCopy} /> : null}
                {isVideo ? (
                  <div className="social-attachment">
                    {preview ? (
                      <video controls playsInline preload="metadata" src={preview} />
                    ) : (
                      <div className="video-placeholder mini">
                        <ComposerIcon name="video" /> {draft.videoName}
                      </div>
                    )}
                    <button className="attachment-remove" type="button" aria-label={copy.removeVideo} onClick={removeVideo}>
                      <ComposerIcon name="close" />
                    </button>
                    {draft.videoName ? <div className="attachment-name">{draft.videoName}</div> : null}
                  </div>
                ) : null}
              </>
            )}
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple={addLimit > 1}
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                choosePhotos(files);
              }}
            />
            <input ref={videoInput} type="file" accept="video/*" hidden onChange={(event) => void chooseVideo(event.target.files?.[0]).finally(() => (event.target.value = ""))} />
          </div>
          <div className="social-modal-footer">
            <div className="social-modal-tools">
              <button
                type="button"
                className="social-tool"
                title={maxImages > 1 ? photoCopy.add : copy.addPhoto}
                aria-label={maxImages > 1 ? photoCopy.add : copy.addPhoto}
                onClick={() => (photos.tiles.length >= addLimit && !isVideo ? problem("tooMany", addLimit) : photoInput.current?.click())}
              >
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
              <button type="submit" className="social-submit" disabled={!ready || busy || pending}>
                {busy ? copy.uploading : visitor ? copy.joinToPost : editing ? copy.save : copy.post}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
