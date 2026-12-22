"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { announcePoints } from "@/components/points/announce";
import { deletePostAction } from "@/lib/club/actions";
import { toggleSaveAction } from "@/lib/club/engage-actions";
import { hidePostAction, removeTagAction, reportPostReasonAction } from "@/lib/club/feed-actions";
import type { ComposeStart } from "@/lib/club/compose-fields";
import { editMinutesLeft } from "@/lib/club/edit-window";
import { feedPath } from "@/lib/club/links";
import { isPostPage, REPORT_CONTEXT_MAX, REPORT_REASONS, type ReportReason } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC18_NETWORK_COPY } from "@/lib/i18n/dec18-network";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { format, plural } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { countPostShare } from "@/lib/impact/share-beacon";

import { ComposeModal, type ComposeAuthor } from "./compose-modal";
import { Icon, type IconName } from "./icon";
import { Modal } from "./modal";
import { Popup } from "./popup";
import { copyWithToast } from "./share-menu";
import { markGone, setSaved, useGone, useSaved } from "./post-store";
import { askToJoin } from "./shell-events";

import "./network-dec22.css";

/**
 * A post's "..." menu (design post-menu): Copy post link and Save post /
 * Remove from saved for everyone; Edit post and Delete post (with its
 * confirmation) on one's own; Hide from feed and Report post (a reason and
 * optional context) on other people's. A post of another of the member's
 * profiles (`manage`, 18 Dec 2026) keeps Edit and Delete, naming the author,
 * and Hide; there is nothing to report in it. Edit is offered only in the
 * first 30 minutes after publishing, with the minutes left under it
 * (lib/club/edit-window.ts, 22 Dec 2026); the server refuses later edits. A visitor's actions lead to sign-in.
 * Also the footer's bookmark (PostSaveButton) and the card's frame that
 * leaves the page once the post is hidden or deleted (PostFrame).
 */

function go(href: string) {
  window.location.assign(href);
}

/** After deleting a post on its own page: how long the soft navigation to the feed may take before a full load. */
const LEAVE_FALLBACK_MS = 6000;

export function PostFrame({ postId, id, className, children }: { postId: string; id: string; className: string; children: ReactNode }) {
  const gone = useGone(postId);
  if (gone) return null;
  return (
    <article className={className} id={id}>
      {children}
    </article>
  );
}

async function toggleSaved(postId: string, locale: Locale, signIn: string | null) {
  const copy = FEED_COPY[locale].menu;
  if (signIn) return askToJoin(signIn);
  const result = await toggleSaveAction("post", postId);
  if (result.ok) {
    setSaved(postId, result.on);
    toast.success(result.on ? copy.saved : copy.unsaved);
  } else if (result.error === "signin") go("/sign-in");
  else toast.error(copy.generic);
}

/** The footer's bookmark, last and icon only (design: title "Save post"). */
export function PostSaveButton({ postId, initialOn, locale, signIn }: { postId: string; initialOn: boolean; locale: Locale; signIn: string | null }) {
  const on = useSaved(postId, initialOn);
  const [pending, start] = useTransition();
  const copy = FEED_COPY[locale].card;
  return (
    <button
      type="button"
      className={`post-action ${on ? "active" : ""}`.trim()}
      title={on ? copy.removeSaved : copy.savePost}
      aria-label={on ? copy.removeSaved : copy.savePost}
      aria-pressed={on}
      disabled={pending}
      onClick={() => start(() => toggleSaved(postId, locale, signIn))}
    >
      <Icon name="bookmark" />
    </button>
  );
}

export type PostEditData = Omit<ComposeStart, "id"> & { votes: number; /** When the post was published (ISO): the edit window starts there. */ createdAt: string };

export function PostMenu({
  postId,
  own,
  manage = own,
  locale,
  signIn,
  shareUrl,
  saved,
  edit,
  author,
  tagHolder = null,
}: {
  postId: string;
  /** Written as the profile the viewer acts as. */
  own: boolean;
  /** Written as any of the viewer's profiles: they may edit and delete it. */
  manage?: boolean;
  locale: Locale;
  /** Sign-in address for a visitor; null when signed in. */
  signIn: string | null;
  shareUrl: string;
  saved: boolean;
  /** The post as the composer edits it (posts of the viewer's profiles). */
  edit: PostEditData | null;
  /** The profile the edit shows as. */
  author: ComposeAuthor | null;
  /** One of the viewer's profiles tagged on the post: "Remove my tag" (22 Dec 2026). */
  tagHolder?: string | null;
}) {
  const copy = FEED_COPY[locale];
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // When the menu was opened: "Edit post" and its minutes are worked out for that moment.
  const [openedAt, setOpenedAt] = useState(0);
  const [modal, setModal] = useState<"report" | "delete" | "edit" | null>(null);
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [context, setContext] = useState("");
  const [pending, start] = useTransition();
  const isSaved = useSaved(postId, saved);
  const close = () => setOpen(false);
  // Another of the member's profiles wrote it: the author is named.
  const sibling = manage && !own ? author?.name : undefined;
  const words = DEC18_NETWORK_COPY[locale].post;
  const editLeft = edit && openedAt ? editMinutesLeft(edit.createdAt, new Date(openedAt)) : 0;

  const item = (icon: IconName, label: string, onClick: () => void) => (
    <button type="button" role="menuitem" disabled={pending} onClick={onClick}>
      <Icon name={icon} />
      {label}
    </button>
  );

  return (
    <>
      <button ref={button} type="button" className="iconbtn" title={copy.menu.options} aria-label={copy.menu.options} aria-haspopup="menu" aria-expanded={open} onClick={() => {
          setOpenedAt(Date.now());
          setOpen((value) => !value);
        }}>
        <Icon name="more" />
      </button>
      {open ? (
        <Popup anchor={button} onClose={close} label={copy.menu.options}>
          {item("link", copy.menu.copyLink, () => {
            close();
            countPostShare(postId);
            void copyWithToast(shareUrl, copy.menu.linkCopied, copy.share.shareLink);
          })}
          {item("bookmark", isSaved ? copy.menu.removeSaved : copy.menu.savePost, () => {
            close();
            start(() => toggleSaved(postId, locale, signIn));
          })}
          {manage ? (
            <>
              {edit && editLeft > 0 ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={pending}
                  onClick={() => {
                    close();
                    if (edit.format === "poll" && edit.votes > 0) {
                      toast.error(copy.composer.pollLocked);
                      return;
                    }
                    setModal("edit");
                  }}
                >
                  <Icon name="edit" />
                  <span className="n22-menu-two">
                    {sibling ? format(words.edit, { name: sibling }) : copy.menu.editPost}
                    <small>{plural(DEC22_NETWORK_COPY[locale].edit.left, editLeft, { n: editLeft })}</small>
                  </span>
                </button>
              ) : null}
              {item("close", sibling ? format(words.delete, { name: sibling }) : copy.menu.deletePost, () => {
                close();
                setModal("delete");
              })}
            </>
          ) : null}
          {tagHolder
            ? item("close", DEC22_NETWORK_COPY[locale].tag.removeMine, () => {
                close();
                start(async () => {
                  const result = await removeTagAction(postId, tagHolder);
                  if (result.ok) {
                    toast.success(DEC22_NETWORK_COPY[locale].tag.removed);
                    router.refresh();
                  } else toast.error(copy.menu.generic);
                });
              })
            : null}
          {own ? null : (
            <>
              {item("hide", copy.menu.hide, () => {
                close();
                if (signIn) return askToJoin(signIn);
                start(async () => {
                  const result = await hidePostAction(postId);
                  if (result.ok) {
                    markGone(postId);
                    toast.success(copy.menu.hidden);
                  } else toast.error(copy.menu.generic);
                });
              })}
              {manage
                ? null
                : item("flag", copy.menu.report, () => {
                    close();
                    if (signIn) return askToJoin(signIn);
                    setModal("report");
                  })}
            </>
          )}
        </Popup>
      ) : null}
      {modal === "delete" ? (
        <Modal title={copy.menu.deleteTitle} size="narrow" closeLabel={copy.menu.cancel} onClose={() => setModal(null)}>
          <p className="sub">
            {sibling ? `${format(words.author, { name: sibling })} ` : null}
            {copy.menu.deleteBody}
          </p>
          <div className="form-footer">
            <button type="button" className="btn" onClick={() => setModal(null)}>
              {copy.menu.cancel}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await deletePostAction(postId);
                  if (!result.ok) {
                    toast.error(copy.menu.generic);
                    return;
                  }
                  setModal(null);
                  markGone(postId);
                  announcePoints();
                  toast.success(copy.menu.deleted);
                  // design confirm-delete-post: from the post's own page, back to the feed (15 Dec 2026: push + refresh
                  // left the member on /post/<id>, now "Post not found"). Replace without a refresh, so Back does not
                  // return to it; if the soft navigation has not happened after a few seconds, load the feed.
                  const here = window.location.pathname;
                  if (isPostPage(here, postId)) {
                    const feed = feedPath(locale);
                    router.replace(feed);
                    window.setTimeout(() => {
                      if (window.location.pathname === here) window.location.replace(feed);
                    }, LEAVE_FALLBACK_MS);
                    return;
                  }
                  // In a list (the feed, a profile) the card has left; the counts refresh.
                  router.refresh();
                })
              }
            >
              <Icon name="check" /> {copy.menu.deletePost}
            </button>
          </div>
        </Modal>
      ) : null}
      {modal === "report" ? (
        <Modal title={copy.menu.reportTitle} closeLabel={copy.menu.cancel} onClose={() => setModal(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              start(async () => {
                const result = await reportPostReasonAction(postId, reason, context);
                if (!result.ok) {
                  if (result.error === "signin") return go(signIn ?? "/sign-in");
                  toast.error(copy.menu.generic);
                  return;
                }
                setModal(null);
                setContext("");
                toast.success(result.state === "already" ? copy.menu.alreadyReported : copy.menu.reported);
              });
            }}
          >
            <label className="field">
              <span>{copy.menu.reason}</span>
              <select name="reason" value={reason} onChange={(event) => setReason(event.target.value as ReportReason)}>
                {REPORT_REASONS.map((key) => (
                  <option key={key} value={key}>
                    {copy.menu.reasons[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{copy.menu.context}</span>
              <textarea name="context" maxLength={REPORT_CONTEXT_MAX} placeholder={copy.menu.contextPlaceholder} value={context} onChange={(event) => setContext(event.target.value)} />
            </label>
            <div className="form-footer">
              <button type="button" className="btn" onClick={() => setModal(null)}>
                {copy.menu.cancel}
              </button>
              <button type="submit" className="btn primary" disabled={pending}>
                <Icon name="flag" /> {copy.menu.submitReport}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
      {modal === "edit" && edit ? (
        <ComposeModal
          locale={locale}
          author={author}
          visitor={false}
          initial={{ ...edit, id: postId }}
          join={{ signUp: "/sign-up?source=network", signIn: "/sign-in?source=network" }}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
