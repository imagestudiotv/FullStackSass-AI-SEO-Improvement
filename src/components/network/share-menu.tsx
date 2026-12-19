"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";

import { absoluteShareUrl, shareChannelUrl, shareEmbedCode, type ShareChannel } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { countPostShare } from "@/lib/impact/share-beacon";

import { Icon } from "./icon";
import { Modal } from "./modal";
import { Popup } from "./popup";

/**
 * Share (design openShareMenu, showShareEmbed, shareMore, downloadShareCard):
 * a menu with Copy link, Embed, LinkedIn, Facebook, X, WhatsApp, Download as
 * image and More options. Used for posts (the post footer) and profiles
 * (the profile stream). `url` is the absolute public address.
 */

const SHARE_ICONS: Record<string, string> = {
  share: '<path d="M13 4v5c-5.5 0-9 2.5-10 8 3-3.2 6-4 10-4v5l8-7-8-7Z"/>',
  link: '<path d="m10 13 4-4M8 16l-1 1a3.5 3.5 0 1 1-5-5l4-4a3.5 3.5 0 0 1 5 0m5 0 1-1a3.5 3.5 0 1 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 1) scale(.9)"/>',
  embed: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  linkedin:
    '<rect x="1" y="1" width="22" height="22" rx="11" fill="#0a66c2" stroke="none"/><path d="M6.5 9.5h2.7V18H6.5zM11 9.5h2.6v1.2c.7-1 1.5-1.4 2.8-1.4 2.6 0 3.3 1.5 3.3 4V18H17v-4.1c0-1.3-.3-2.2-1.6-2.2s-1.8 1-1.8 2.2V18H11z" fill="white" stroke="none"/><circle cx="7.85" cy="6.7" r="1.5" fill="white" stroke="none"/>',
  facebook:
    '<circle cx="12" cy="12" r="11" fill="#1877f2" stroke="none"/><path d="M13.5 21.8V13h3l.5-3h-3.5V8c0-1 .5-1.5 1.6-1.5H17V3.8c-.8-.1-1.5-.3-2.6-.3-2.7 0-4.5 1.6-4.5 4.6V10H7v3h2.9v8.8" fill="white" stroke="none"/>',
  x: '<circle cx="12" cy="12" r="11" fill="#15171c" stroke="none"/><path d="M6 5.7h3.5l8.8 12.6h-3.5L6 5.7Zm.2 12.6 5.1-6m1.9-2 4.3-4.6" stroke="white" stroke-width="1.35"/>',
  whatsapp:
    '<circle cx="12" cy="12" r="11" fill="#20bf63" stroke="none"/><path d="M5.5 18.3l.9-3A6.4 6.4 0 1 1 9 18l-3.5.3Z" stroke="white" stroke-width="1.35"/><path d="M9 8.3c-.9.4-1.3 1.6-.2 3.4 1 1.8 3 3.2 4.6 3.1 1 0 1.9-.9 1.6-1.4-.5-.5-1.5-1-2-1-.3.1-.5.8-.9.8-.8-.2-2-1.3-2.2-2 .1-.4.7-.7.6-1.1-.2-.6-.9-1.9-1.5-1.8Z" fill="white" stroke="none"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  gmail:
    '<rect x="1" y="3" width="22" height="18" rx="4" fill="white" stroke="none"/><path d="M3 19V6l9 7 9-7v13" stroke="#ea4335" stroke-width="3"/><path d="M3 8v11" stroke="#4285f4" stroke-width="3"/><path d="M21 8v11" stroke="#34a853" stroke-width="3"/>',
};

/** The design's shareIcon: static markup from the design, never user input. */
export function ShareIcon({ name }: { name: string }) {
  return (
    <svg
      className={`share-symbol share-symbol-${name}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: SHARE_ICONS[name] ?? SHARE_ICONS.more }}
    />
  );
}

/** Copies text, with the design's toast; falls back to a prompt where the clipboard is refused. */
export async function copyWithToast(text: string, done: string, promptLabel: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    window.prompt(promptLabel, text);
  }
}

/** Wraps text into lines that fit `width` on the canvas, breaking long words (design downloadShareCard). */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const chunks: string[] = [];
      let chunk = "";
      for (const char of word) {
        if (ctx.measureText(chunk + char).width > width && chunk) {
          chunks.push(chunk);
          chunk = "";
        }
        chunk += char;
      }
      chunks.push(chunk);
      for (const part of chunks) {
        const candidate = line ? `${line} ${part}` : part;
        if (ctx.measureText(candidate).width > width && line) {
          lines.push(line);
          line = part;
        } else line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** The branded 1200x1000 PNG quote card (design downloadShareCard), saved as repget-<id>.png. */
export function downloadShareCard(input: { id: string; name: string; handle: string; text: string; fallback: string; done: string; failed: string }): void {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    canvas.width = 1200;
    canvas.height = 1000;
    ctx.fillStyle = "#18191d";
    ctx.fillRect(0, 0, 1200, 1000);
    ctx.fillStyle = "#ff783d";
    ctx.fillRect(0, 0, 1200, 12);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 34px Arial,sans-serif";
    ctx.fillText("RepGet", 66, 90);
    ctx.fillStyle = "#ff783d";
    ctx.font = "600 23px Arial,sans-serif";
    ctx.fillText("NETWORK", 208, 90);
    ctx.strokeStyle = "#393b42";
    ctx.beginPath();
    ctx.moveTo(66, 126);
    ctx.lineTo(1134, 126);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 31px Arial,sans-serif";
    ctx.fillText(input.name.slice(0, 48), 66, 190);
    ctx.fillStyle = "#c1c3ca";
    ctx.font = "24px Arial,sans-serif";
    ctx.fillText(`@${input.handle.slice(0, 48)}`, 66, 228);
    let text = input.text.trim() || input.fallback;
    if (text.length > 750) text = `${text.slice(0, 747)}…`;
    ctx.font = "500 38px Arial,sans-serif";
    ctx.fillStyle = "#ffffff";
    let lines = wrapLines(ctx, text, 1068);
    const maxLines = 12;
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(`${last}…`).width > 1068) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last}…`;
    }
    let y = 305;
    for (const line of lines) {
      if (y > 850) break;
      ctx.fillText(line, 66, y);
      y += 49;
    }
    ctx.fillStyle = "#393b42";
    ctx.fillRect(66, 894, 1068, 1);
    ctx.fillStyle = "#ffae87";
    ctx.font = "25px Arial,sans-serif";
    ctx.fillText(`repget.com/@${input.handle.slice(0, 55)}`, 66, 947);
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error(input.failed);
        return;
      }
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `repget-${input.id.replace(/[^a-z0-9-]/gi, "-")}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 2000);
      toast.success(input.done);
    }, "image/png");
  } catch {
    toast.error(input.failed);
  }
}

export function ShareMenu(props: {
  url: string;
  title: string;
  text: string;
  kind: "post" | "profile";
  name: string;
  handle: string;
  locale: Locale;
  /** Optional: the opener's class (the post footer's .post-action by default) and label. */
  className?: string;
  label?: string;
}) {
  const { title, text, kind, name, handle, locale } = props;
  // A site path is made absolute: a relative one broke every channel (15 Dec 2026).
  const url = absoluteShareUrl(props.url);
  const copy = FEED_COPY[locale].share;
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<"embed" | "more" | null>(null);
  const id = url.replace(/[?#].*$/, "").split("/").filter(Boolean).pop() ?? handle;
  const message = (text || title).trim() || copy.sharedFallback;
  const subject = kind === "profile" ? copy.emailSubjectProfile : copy.emailSubjectPost;
  const embed = shareEmbedCode({ url, name, text: text || title, kind, onNetwork: copy.onNetwork, viewLabel: kind === "profile" ? copy.viewProfile : copy.viewPost });
  const close = () => setOpen(false);
  // RepGet Impact counts a post's shares (docs/impact.md): once per person, post and day, no personal data.
  const shared = () => {
    if (kind === "post") countPostShare(id);
  };
  const channel = (target: ShareChannel) => {
    close();
    shared();
    const href = shareChannelUrl(target, url, message, subject);
    if (target === "email") window.location.assign(href);
    else window.open(href, "_blank", "noopener,noreferrer");
  };
  const item = (label: string, icon: string, onClick: () => void) => (
    <button type="button" role="menuitem" className="share-menu-item" onClick={onClick}>
      <ShareIcon name={icon} />
      <span>{label}</span>
    </button>
  );
  const menuLabel = kind === "profile" ? copy.shareProfile : copy.sharePost;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={props.className ?? "post-action"}
        data-action={kind === "post" ? "share-post" : "share-profile"}
        title={props.label ?? copy.share}
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <ShareIcon name="share" /> <span>{props.label ?? copy.share}</span>
      </button>
      {open ? (
        <Popup anchor={button} onClose={close} className="share-popup" label={menuLabel} above>
          {item(copy.copyLink, "link", () => {
            close();
            shared();
            void copyWithToast(url, copy.linkCopied, copy.shareLink);
          })}
          {item(kind === "profile" ? copy.embedProfile : copy.embedPost, "embed", () => {
            close();
            setModal("embed");
          })}
          <div className="share-divider" role="separator" />
          {item("LinkedIn", "linkedin", () => channel("linkedin"))}
          {item("Facebook", "facebook", () => channel("facebook"))}
          {item("X", "x", () => channel("x"))}
          {item("WhatsApp", "whatsapp", () => channel("whatsapp"))}
          <div className="share-divider" role="separator" />
          {item(copy.downloadImage, "download", () => {
            close();
            downloadShareCard({ id, name, handle, text: text || title, fallback: copy.sharedFallback, done: copy.imageDownloaded, failed: copy.imageFailed });
          })}
          {item(copy.moreOptions, "more", () => {
            close();
            setModal("more");
          })}
        </Popup>
      ) : null}
      {modal === "embed" ? (
        <Modal title={kind === "profile" ? copy.embedProfile : copy.embedPost} size="wide" closeLabel={copy.close} onClose={() => setModal(null)}>
          <p className="sub">{kind === "profile" ? copy.embedBodyProfile : copy.embedBodyPost}</p>
          <div className="share-embed-preview">
            <b>{name}</b>
            <p>{(text || title).slice(0, 240)}</p>
            <span className="muted small">RepGet Network</span>
          </div>
          <textarea className="share-embed-code" readOnly aria-label={copy.embedCodeLabel} rows={6} value={embed} onClick={(event) => event.currentTarget.select()} />
          <div className="form-footer">
            <button type="button" className="btn" onClick={() => setModal(null)}>
              {copy.close}
            </button>{" "}
            <button type="button" className="btn primary" onClick={() => { shared(); void copyWithToast(embed, copy.embedCopied, copy.embedCodeLabel); }}>
              <Icon name="copy" /> {copy.copyEmbed}
            </button>
          </div>
        </Modal>
      ) : null}
      {modal === "more" ? (
        <Modal title={menuLabel} size="wide" closeLabel={copy.close} onClose={() => setModal(null)}>
          <div className="share-url-box">
            <input readOnly value={url} aria-label={copy.shareLink} onClick={(event) => event.currentTarget.select()} />
            <button type="button" className="btn sm" onClick={() => { shared(); void copyWithToast(url, copy.linkCopied, copy.shareLink); }}>
              <Icon name="copy" /> {copy.copyLink}
            </button>
          </div>
          <div className="share-more-grid selected-share-grid">
            {(
              [
                ["gmail", "Gmail"],
                ["facebook", "Facebook"],
                ["x", "X"],
                ["linkedin", "LinkedIn"],
                ["whatsapp", "WhatsApp"],
              ] as const
            ).map(([icon, label]) => (
              <button key={icon} type="button" onClick={() => channel(icon)}>
                <ShareIcon name={icon} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <p className="muted small">{kind === "profile" ? copy.moreNoteProfile : copy.moreNotePost}</p>
        </Modal>
      ) : null}
    </>
  );
}
