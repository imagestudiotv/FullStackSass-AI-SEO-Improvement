"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  composeInput,
  composeProblem,
  emptyFields,
  hasContent,
  packDraft,
  switchFields,
  unpackDraft,
  type ComposeDrafts,
  type ComposeFields,
  type ComposeFormat,
  type ComposeProblem,
  type ComposeStart,
} from "@/lib/club/compose-fields";
import { announcePoints } from "@/components/points/announce";
import { NETWORK_POST_EDIT_MINUTES } from "@/lib/club/config";
import { postImageLimitAction, publishFeedPostAction, updateFeedPostAction } from "@/lib/club/feed-actions";
import { mediaProblem } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { DEC19_NETWORK_COPY } from "@/lib/i18n/dec19-network";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { plural } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { smallest } from "@/lib/images/small-copy";

import { ComposeForm } from "./compose-form";
import { droppedPhotos, tooManyPhotos, usePhotoDraft, type PhotoProblem } from "./compose-photos";
import { ComposePreview } from "./compose-preview";
import { ComposeTags } from "./compose-tags";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { compressPhoto, uploadPostPhoto } from "./photo-compress";
import { uploadPostVideo } from "./post-video-upload";
import { ShellIcon, type ShellIconName } from "./shell-icon";
import type { Cover } from "./video-cover";

import "./network-feed17.css";

/**
 * The post window (16 Dec 2026 design .create-dialog): a format - nine of
 * them - its fields (compose-form.tsx), and the post as the feed will draw
 * it (compose-preview.tsx), side by side; on phones one under the other.
 * Each format keeps what was typed while the window is open. Photos (up to
 * 10 with Admin's switch on, each up to 20 MB, shrunk in the browser -
 * compose-photos.tsx; they can also be dropped on the window or pasted into
 * it) or one video (50 MB - post-video-upload.ts) are uploaded as soon as
 * chosen; the cover chosen for a video (video-cover.tsx) with Publish.
 *
 * It closes with the cross or Escape, not with a click beside it, and hands
 * back what was typed so the same page can open it again with it. A visitor
 * writes too: "Join to post" keeps the text in this browser and opens the
 * join prompt; back with ?compose=1 it is restored. The same window edits a
 * post, which keeps its kind.
 */

export type ComposeAuthor = { id: string; name: string; handle: string; logoUrl: string | null };

/** What was typed when the window closed without publishing. */
export type KeptDraft = { format: ComposeFormat; drafts: ComposeDrafts };

/** A visitor's draft waits here while they join or sign in (text only; not media). */
export const DRAFT_KEY = "rgn-compose-draft";

export function readSavedDraft(): KeptDraft | null {
  try {
    const draft = unpackDraft(window.localStorage.getItem(DRAFT_KEY));
    return draft ? { format: draft.format, drafts: { [draft.format]: draft.fields } } : null;
  } catch {
    return null;
  }
}

function saveDraft(format: ComposeFormat, fields: ComposeFields) {
  try {
    window.localStorage.setItem(DRAFT_KEY, packDraft(format, fields));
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

const FORMAT_ICONS: Record<ComposeFormat, ShellIconName> = {
  post: "message",
  photo: "image",
  video: "video",
  background: "text",
  intro: "user",
  opportunity: "handshake",
  launch: "megaphone",
  growth: "chart",
  poll: "poll",
};

/** An opportunity's own picture (design: JPG, PNG or WebP up to 10 MB). */
const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PICTURE_MAX_BYTES = 10 * 1024 * 1024;

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="file"]),select:not([disabled]),textarea:not([disabled]),video[controls]';

/** Brings a part of the window into view (its own scrolling), without movement for a reader who asked for none. */
function showPart(element: HTMLElement | null) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
}

type Video = { url: string | null; name: string | null; preview: string | null };

export function ComposeModal({
  locale,
  author,
  visitor,
  initial,
  join,
  onClose,
  onDone,
}: {
  locale: Locale;
  /** The acting profile; null for a visitor or a member without a profile. */
  author: ComposeAuthor | null;
  visitor: boolean;
  initial: ComposeStart;
  /** Where a visitor joins or signs in (both come back with ?compose=1). */
  join: { signUp: string; signIn: string };
  /** `kept`: what was typed, to open the window again with it. */
  onClose: (kept: KeptDraft | null) => void;
  /** After a publish or a save. */
  onDone: (result: { published: boolean; format: ComposeFormat }) => void;
}) {
  const copy = FEED_COPY[locale].composer;
  const words = DEC17_FEED_COPY[locale];
  const photoCopy = DEC12_NETWORK_COPY[locale].photos;
  const several = DEC19_NETWORK_COPY[locale].photos;
  const mediaCopy = DEC22_NETWORK_COPY[locale].media;
  const id = useId();
  const editing = Boolean(initial.id);
  const opportunityOnly = !editing && initial.formats.length === 1 && initial.formats[0] === "opportunity";
  const [format, setFormat] = useState<ComposeFormat>(initial.format);
  const [drafts, setDrafts] = useState<ComposeDrafts>(initial.drafts);
  const fields = drafts[format] ?? emptyFields();
  const [shown, setShown] = useState<{ field: ComposeProblem["field"]; text: string } | null>(null);
  const [video, setVideo] = useState<Video | null>(initial.video ? { ...initial.video, preview: initial.video.url } : null);
  const storedCover = initial.video?.coverUrl ?? null;
  const [cover, setCover] = useState<Cover | null>(storedCover ? { from: "picture", url: storedCover, blob: null, preview: smallest(storedCover) } : null);
  const [uploading, setUploading] = useState(false);
  const held = initial.photos.length;
  const [maxPhotos, setMaxPhotos] = useState(Math.max(1, held));
  // How many photos may be added (the switch's limit): an edited post can hold more (made while the switch was on) but gains none past it.
  const [addLimit, setAddLimit] = useState(maxPhotos);
  // The switch's limit once known; files chosen before it arrives wait for it, so none is left out by mistake.
  const limit = useRef<Promise<number | null> | null>(null);
  const [dropping, setDropping] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pending, start] = useTransition();
  const upload = useRef(0);
  const previewUrl = useRef<string | null>(null);
  const coverUrl = useRef<string | null>(null);
  const dialog = useRef<HTMLElement>(null);
  const details = useRef<HTMLFormElement>(null);
  const preview = useRef<HTMLElement>(null);

  const onPhotoProblem = useCallback(
    (kind: PhotoProblem, max?: number, left?: number) =>
      toast.error(
        kind === "tooMany"
          ? `${plural(several.leftOut, left ?? 1, { n: left ?? 1 })} ${tooManyPhotos(photoCopy.tooMany, max ?? 1)}`
          : kind === "tooManyVideos"
            ? `${plural(several.leftOut, left ?? 1, { n: left ?? 1 })} ${plural(mediaCopy.tooManyVideos, max ?? 2, { max: max ?? 2 })}`
          : kind === "videoInvalid"
            ? mediaCopy.videoInvalid
          : kind === "invalid"
            ? photoCopy.invalid
            : kind === "unreadable"
              ? photoCopy.unreadable
              : kind === "not_configured"
                ? copy.uploadUnavailable
                : copy.uploadFailed,
      ),
    [photoCopy, several, copy, mediaCopy],
  );
  const uploadAs = visitor || !author ? null : author.id;
  // Photos and videos in the same post (22 Dec 2026): videos join while several items are allowed.
  const photos = usePhotoDraft({ initial: initial.photos, max: maxPhotos, videos: true, uploadAs, onProblem: onPhotoProblem });
  const picture = usePhotoDraft({ initial: initial.picture, max: 1, uploadAs, onProblem: onPhotoProblem });

  // How many photos a post may have now (Admin's switch); asked again when the answer did not arrive.
  const askLimit = useCallback(() => {
    const asked = postImageLimitAction()
      .then((answer) => Math.max(1, answer))
      .catch(() => null);
    limit.current = asked;
    return asked;
  }, []);
  useEffect(() => {
    let live = true;
    void askLimit().then((answer) => {
      if (!live || answer === null) return;
      setMaxPhotos(Math.max(answer, held, 1));
      setAddLimit(answer);
    });
    return () => {
      live = false;
    };
  }, [askLimit, held]);

  // The chosen video's preview and its cover's are released with the window.
  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      if (coverUrl.current) URL.revokeObjectURL(coverUrl.current);
    },
    [],
  );

  const close = useCallback(() => onClose(!editing && hasContent(drafts) ? { format, drafts } : null), [onClose, editing, drafts, format]);
  const closeNow = useRef(close);
  useEffect(() => {
    closeNow.current = close;
  }, [close]);

  // The page behind does not scroll, Escape closes, Tab stays inside, and the focus returns to where it was.
  useEffect(() => {
    if (joining) return;
    const overflow = document.body.style.overflow;
    const before = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    dialog.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      const box = dialog.current;
      if (event.defaultPrevented || !box) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeNow.current();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.offsetParent !== null && !element.closest("[inert]"));
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      const at = document.activeElement;
      const inside = box.contains(at);
      if (event.shiftKey && (!inside || at === box || at === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || at === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
      before?.focus?.({ preventScroll: true });
    };
  }, [joining]);

  const set = (change: Partial<ComposeFields>) => {
    setShown(null);
    setDrafts((current) => ({ ...current, [format]: { ...(current[format] ?? emptyFields()), ...change } }));
  };

  const choose = (next: ComposeFormat) => {
    if (next === format) return;
    setShown(null);
    setDrafts((current) => ({ ...current, [next]: switchFields(current, format, next) }));
    setFormat(next);
  };

  const addPhotos = async (files: File[]) => {
    setShown(null);
    const allowed = (await (limit.current ?? askLimit())) ?? (await askLimit()) ?? addLimit;
    setMaxPhotos(Math.max(allowed, held, 1));
    setAddLimit(allowed);
    photos.add(files, allowed);
  };

  /** Photos dropped on the window or pasted into it: the Photo format takes them, after those already there. */
  const takePhotos = (files: File[]) => {
    choose("photo");
    void addPhotos(files);
  };

  const chooseCover = (from: Cover["from"], picture: Blob) => {
    const before = coverUrl.current;
    coverUrl.current = URL.createObjectURL(picture);
    setCover({ from, url: null, blob: picture, preview: coverUrl.current });
    if (before) URL.revokeObjectURL(before);
  };

  const addCover = async (file: File, shape: number | null) => {
    if (mediaProblem("photo", file)) {
      toast.error(photoCopy.invalid);
      return;
    }
    const ticket = upload.current;
    const prepared = await compressPhoto(file, shape);
    if (upload.current !== ticket) return;
    if (prepared) chooseCover("picture", prepared.blob);
    else toast.error(photoCopy.unreadable);
  };

  const dropCover = () => {
    setCover(null);
    if (coverUrl.current) URL.revokeObjectURL(coverUrl.current);
    coverUrl.current = null;
  };

  const addPicture = (files: File[]) => {
    const file = files[0];
    if (!PICTURE_TYPES.includes(file.type) || file.size > PICTURE_MAX_BYTES) {
      setShown({ field: "picture", text: words.errors.pictureFile });
      return;
    }
    setShown(null);
    // One picture: a new one takes the place of the last.
    const before = picture.tiles;
    for (const tile of before) picture.remove(tile.key);
    picture.add([file], before.length + 1);
  };

  const dropVideo = () => {
    upload.current++;
    setUploading(false);
    setVideo(null);
    dropCover();
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
  };

  const addVideo = async (file: File) => {
    const wrong = mediaProblem("video", file);
    if (wrong) {
      setShown({ field: "media", text: wrong === "video_size" ? copy.videoSize : copy.videoInvalid });
      return;
    }
    dropVideo();
    setShown(null);
    const ticket = ++upload.current;
    previewUrl.current = URL.createObjectURL(file);
    setVideo({ url: null, name: file.name, preview: previewUrl.current });
    // A visitor's media stays a preview: there is no account to store it under yet.
    if (!uploadAs) return;
    setUploading(true);
    try {
      const url = await uploadPostVideo(file, uploadAs);
      if (upload.current === ticket) setVideo((current) => (current ? { ...current, url } : current));
    } catch (error) {
      if (upload.current !== ticket) return;
      const code = error instanceof Error ? error.message : "generic";
      dropVideo();
      toast.error(code === "not_configured" ? copy.uploadUnavailable : code === "video_size" ? copy.videoSize : code === "video" ? copy.videoInvalid : copy.uploadFailed);
    } finally {
      if (upload.current === ticket) setUploading(false);
    }
  };

  const tray = format === "photo" ? photos : format === "opportunity" && fields.visual === "custom" ? picture : null;
  const busy = (format === "video" && uploading) || Boolean(tray?.busy);

  const say = (problem: ComposeProblem) => {
    setShown({ field: problem.field, text: words.errors[problem.error] });
    window.setTimeout(() => document.getElementById(`${id}-${problem.field}`)?.focus(), 0);
  };

  const submit = () => {
    if (busy || pending) return;
    const problem = composeProblem(format, fields, { photos: photos.tiles.length, video: video !== null, picture: picture.tiles.length > 0 });
    if (problem) return say(problem);
    if (tray?.failed) {
      toast.error(copy.uploadFailed);
      return;
    }
    if (visitor) {
      saveDraft(format, fields);
      setJoining(true);
      return;
    }
    start(async () => {
      let videoCoverUrl = format === "video" ? (cover?.url ?? null) : null;
      if (format === "video" && cover?.blob && uploadAs) {
        try {
          videoCoverUrl = (await uploadPostPhoto(cover.blob, uploadAs, () => undefined, undefined, true)).url;
        } catch (error) {
          toast.error(error instanceof Error && error.message === "not_configured" ? copy.uploadUnavailable : DEC19_NETWORK_COPY[locale].cover.failed);
          return;
        }
        // Kept, so a second try after a refused post does not send it again.
        const stored = videoCoverUrl;
        setCover((current) => (current?.blob === cover.blob ? { ...current, url: stored, blob: null } : current));
      }
      const input = composeInput(format, fields, { photos: photos.images, picture: picture.images, videoUrl: video?.url ?? null, videoName: video?.name ?? null, videoCoverUrl }, author?.id ?? null);
      const result = await (initial.id ? updateFeedPostAction(initial.id, input) : publishFeedPostAction(input)).catch(() => ({ ok: false as const, error: "generic" as const }));
      if (!result.ok) {
        if (result.error === "signin") {
          saveDraft(format, fields);
          setJoining(true);
          return;
        }
        if (result.error === "edit_closed") {
          toast.error(plural(DEC22_NETWORK_COPY[locale].edit.closed, NETWORK_POST_EDIT_MINUTES, { minutes: NETWORK_POST_EDIT_MINUTES }));
          return;
        }
        toast.error(copy.errors[result.error] ?? (words.errors as Record<string, string>)[result.error] ?? copy.errors.generic);
        return;
      }
      clearSavedDraft();
      toast.success(initial.id ? copy.updated : copy.published);
      announcePoints();
      onDone({ published: !initial.id, format });
    });
  };

  if (joining) {
    return (
      <Modal title={copy.joinTitle} closeLabel={copy.close} onClose={close}>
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

  const picker = initial.formats.length > 1;
  const ready = visitor ? copy.joinToPost : editing ? words.window.save : opportunityOnly ? words.window.opportunityPublish : words.window.publish;
  const submitLabel = busy ? copy.uploading : pending ? words.window.publishing : ready;
  const takesPhotos = initial.formats.includes("photo") && (format === "photo" || format === "post");

  return (
    <div className="overlay n17-compose-overlay">
      <section
        ref={dialog}
        tabIndex={-1}
        className="n17-compose"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-heading`}
        aria-describedby={`${id}-about`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          // Also without Photo: a file let go here must not replace the page.
          event.preventDefault();
          event.dataTransfer.dropEffect = takesPhotos ? "copy" : "none";
          if (takesPhotos) setDropping(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDropping(false);
        }}
        onDrop={(event) => {
          setDropping(false);
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          const files = droppedPhotos(event.dataTransfer, addLimit > 1);
          if (takesPhotos && files.length) takePhotos(files);
        }}
        onPaste={(event) => {
          const { types } = event.clipboardData;
          const files = droppedPhotos(event.clipboardData, addLimit > 1);
          // Text copied from a document (plain and styled) can carry a picture of itself: the text is what was meant.
          if (!takesPhotos || files.length === 0 || (types.includes("text/plain") && types.includes("text/html"))) return;
          event.preventDefault();
          takePhotos(files);
        }}
      >
        <div className="n17-compose-head">
          <div>
            <div className="n17-kicker">{words.window.kicker}</div>
            <h2 id={`${id}-heading`}>{editing ? words.window.editTitle : opportunityOnly ? words.window.opportunityTitle : words.window.title}</h2>
            <p id={`${id}-about`}>{editing ? words.window.editText : opportunityOnly ? words.window.opportunityText : words.window.text}</p>
          </div>
          <button type="button" className="n17-compose-close" aria-label={words.window.close} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="n17-compose-body">
          <div className="n17-compose-editor">
            {picker ? (
              <>
                <div className="n17-kicker">{words.window.stepFormat}</div>
                <div className="n17-formats" role="group" aria-label={words.window.format}>
                  {initial.formats.map((item) => (
                    <button key={item} type="button" className="n17-format" aria-pressed={item === format} onClick={() => choose(item)}>
                      <ShellIcon name={FORMAT_ICONS[item]} />
                      <span>
                        <strong>{words.formats[item].title}</strong>
                        <small>{words.formats[item].text}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            <form
              ref={details}
              id={`${id}-form`}
              noValidate
              className={dropping ? "n17-compose-form rgn-dropping" : "n17-compose-form"}
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              {dropping ? (
                <div className="rgn-drop-hint" aria-hidden="true">
                  <ComposerIcon name="photo" /> {photoCopy.drop}
                </div>
              ) : null}
              <div className="n17-kicker">{picker ? words.window.stepDetails : opportunityOnly ? words.window.opportunityDetails : words.window.details}</div>
              <ComposeForm
                key={format}
                id={id}
                locale={locale}
                format={format}
                fields={fields}
                set={set}
                problem={shown}
                photos={photos}
                picture={picture}
                maxPhotos={maxPhotos}
                addLimit={addLimit}
                onPhotos={(files) => void addPhotos(files)}
                onPicture={addPicture}
                video={video}
                onVideo={(file) => void addVideo(file)}
                onRemoveVideo={dropVideo}
                cover={cover}
                onCoverMoment={(picture) => chooseCover("moment", picture)}
                onCoverPicture={(file, shape) => void addCover(file, shape)}
                onCoverReset={dropCover}
              />
              {/* Tagging businesses (22 Dec 2026): members only, the search needs an account. */}
              {visitor ? null : <ComposeTags id={id} locale={locale} tags={fields.tags ?? []} onTags={(tags) => set({ tags })} authorId={author?.id ?? null} />}
              <div className="n17-compose-jump">
                <button type="button" className="btn" onClick={() => showPart(preview.current)}>
                  {opportunityOnly ? words.window.opportunityToPreview : words.window.toPreview} <Icon name="chevron" className="sm" />
                </button>
              </div>
              <button type="submit" className="btn n17-dark n17-compose-submit" disabled={busy || pending}>
                {submitLabel} {busy || pending ? null : <Icon name={editing ? "check" : "plus"} className="sm" />}
              </button>
              {visitor ? <p className="n17-hint center">{copy.guestNote}</p> : null}
            </form>
          </div>
          <aside ref={preview} className="n17-compose-preview" aria-label={words.window.preview}>
            <div className="n17-compose-sticky">
              <div className="n17-kicker">{picker ? words.window.stepPreview : words.window.preview}</div>
              <ComposePreview
                locale={locale}
                format={format}
                fields={fields}
                author={visitor ? null : author}
                photos={photos.tiles}
                picture={picture.tiles}
                video={video ? { ...video, cover: cover?.preview ?? null } : null}
              />
              {editing ? null : <p className="n17-hint">{opportunityOnly ? words.window.opportunityNote : words.window.note}</p>}
              <div className="n17-compose-jump">
                <button type="button" className="btn" onClick={() => showPart(details.current)}>
                  {words.window.back}
                </button>
                <button type="submit" form={`${id}-form`} className="btn primary" disabled={busy || pending}>
                  {submitLabel}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
