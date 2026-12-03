"use client";

import { Node, type NodeViewRendererProps } from "@tiptap/core";
import { Loader2 } from "lucide-react";
import { useCallback, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bannerFields, isBannerHtml, type BannerFields } from "@/lib/articles/blocks/banner-fields";
import { convertToHtmlBlock } from "@/lib/articles/html-block-convert";
import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import type { Messages } from "@/lib/i18n/messages";

/**
 * The article HTML block in the editor (lib/articles/html-block.ts): a
 * designed piece shown as it looks, with Edit and Remove, never as code.
 *
 * The node holds the block's whole HTML, root included, as one attribute and
 * is an atom: the editor's schema has no place for styled boxes, so their
 * text cannot be typed into here (it is changed through Edit, as code).
 */

type Words = Messages["app"]["editorUi"];

/**
 * The block drawn in a sandboxed frame: no scripts (no allow-scripts), and its
 * styles stay inside instead of restyling the editor. Same origin only so the
 * frame's height can follow its content.
 */
export function blockFrameDocument(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>html,body{margin:0;padding:0;background:transparent}body{font:16px/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#111}img{max-width:100%}</style></head><body>${html}</body></html>`;
}

function fitFrame(frame: HTMLIFrameElement): () => void {
  let observer: ResizeObserver | null = null;
  const fit = () => {
    const doc = frame.contentDocument;
    if (doc?.documentElement) frame.style.height = `${Math.max(24, doc.documentElement.scrollHeight)}px`;
  };
  const onLoad = () => {
    fit();
    observer?.disconnect();
    const doc = frame.contentDocument;
    if (doc?.body && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(fit);
      observer.observe(doc.body);
    }
  };
  frame.addEventListener("load", onLoad);
  return () => {
    frame.removeEventListener("load", onLoad);
    observer?.disconnect();
  };
}

export type HtmlBlockOptions = {
  /** The wording of the block's label and buttons. */
  words: Partial<Words>;
  /** Opens the code dialog on the block at `pos` (a stable state setter). */
  onEdit: (pos: number, html: string) => void;
};

export const HtmlBlock = Node.create<HtmlBlockOptions>({
  name: "htmlBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return { words: {}, onEdit: () => undefined };
  },

  addAttributes() {
    return {
      html: {
        default: "",
        parseHTML: (element) => element.outerHTML,
        rendered: false,
      },
    };
  },

  parseHTML() {
    // Before the paragraph and div rules, so the block is not read as text.
    return [{ tag: HTML_BLOCK_SELECTOR, priority: 100 }];
  },

  /** The saved HTML: the block exactly as it was (storedRoot). */
  renderHTML({ node }) {
    return storedRoot(node.attrs.html, HTML_BLOCK_SELECTOR) ?? ["div", { "data-repget-block": "html" }];
  },

  addNodeView() {
    return (props) =>
      blockNodeView(props, {
        label: this.options.words.htmlBlockLabel ?? "HTML block",
        removeLabel: this.options.words.htmlBlockRemove ?? "Remove",
        edit: { label: this.options.words.htmlBlockEdit ?? "Edit code", onEdit: this.options.onEdit },
      });
  },
});

/**
 * The stored HTML of a block node as its root element, parsed in an inert
 * <template>, which runs nothing; null when it is not such a block. The
 * content was sanitised on its way in (convertToHtmlBlock, or the server's
 * sanitiser for a stored article), and every save is sanitised again.
 */
function storedRoot(html: unknown, selector: string): HTMLElement | null {
  const template = document.createElement("template");
  template.innerHTML = String(html ?? "");
  const root = template.content.firstElementChild;
  return root && root.matches(selector) ? (root as HTMLElement) : null;
}

/**
 * A stored block drawn in its sandboxed frame, with its label and Remove (and
 * Edit code for the customer's own HTML block). Moved by dragging it.
 */
function blockNodeView(
  { node, getPos, editor }: NodeViewRendererProps,
  options: { label: string; removeLabel: string; edit?: { label: string; onEdit: (pos: number, html: string) => void } },
) {
  let current = node;

  const dom = document.createElement("div");
  dom.contentEditable = "false";
  dom.className = "group relative my-4 rounded-md border border-dashed border-input p-1";

  const bar = document.createElement("div");
  bar.className = "mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground";
  const label = document.createElement("span");
  label.textContent = options.label;
  const actions = document.createElement("span");
  actions.className = "flex gap-1";
  const button = (text: string, handler: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = text;
    element.className = "rounded border border-input bg-background px-2 py-0.5 text-xs text-foreground hover:bg-accent";
    element.addEventListener("click", (event) => {
      event.preventDefault();
      handler();
    });
    return element;
  };
  const position = () => (typeof getPos === "function" ? getPos() : undefined);
  const edit = options.edit;
  if (edit) {
    actions.append(
      button(edit.label, () => {
        const at = position();
        if (typeof at === "number") edit.onEdit(at, String(current.attrs.html ?? ""));
      }),
    );
  }
  actions.append(
    button(options.removeLabel, () => {
      const at = position();
      if (typeof at === "number") editor.chain().focus().deleteRange({ from: at, to: at + current.nodeSize }).run();
    }),
  );
  bar.append(label, actions);

  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.setAttribute("title", options.label);
  frame.setAttribute("tabindex", "-1");
  frame.className = "block w-full border-0";
  frame.style.height = "120px";
  const stopFitting = fitFrame(frame);
  frame.srcdoc = blockFrameDocument(String(node.attrs.html ?? ""));

  const showActions = () => {
    actions.style.display = editor.isEditable ? "" : "none";
  };
  showActions();
  editor.on("update", showActions);
  dom.append(bar, frame);

  return {
    dom,
    update(updated: NodeViewRendererProps["node"]) {
      if (updated.type !== current.type) return false;
      if (updated.attrs.html !== current.attrs.html) frame.srcdoc = blockFrameDocument(String(updated.attrs.html ?? ""));
      current = updated;
      showActions();
      return true;
    },
    // The buttons are ours; the editor would otherwise take the click as a selection.
    stopEvent: (event: Event) => event.target instanceof HTMLElement && event.target.closest("button") !== null,
    ignoreMutation: () => true,
    destroy() {
      stopFitting();
      editor.off("update", showActions);
    },
  };
}

export type DesignedBlockOptions = {
  /** The wording of the block's label and Remove button: the HTML block's own. */
  words: Partial<Words>;
  /** Opens "Edit text" on the banner at `pos` (lib/articles/blocks/banner-fields.ts); without it banners can only be moved or removed. */
  onEditBanner?: (pos: number, html: string) => void;
};

/**
 * RepGet's own designed blocks (lib/articles/blocks/cards.ts: the map card,
 * the contact card's box, the branded graphic's figure), kept whole while a
 * customer edits the article around them. Without this node the editor had
 * no place for their styled boxes, so opening and saving an article turned
 * each card into plain paragraphs. Like the HTML block an atom holding its
 * whole HTML: it can be moved or removed, not typed into. The contact card's
 * heading (h2#article-contact) stays an ordinary heading above it, and the
 * TL;DR, Sources and Recommended lists are ordinary headings (ids kept by
 * HeadingIds) and lists. The header and footer banners (lib/articles/blocks/
 * banner-html.ts) also have "Edit text": their lines, button text and link,
 * changed in place so the banner keeps its design.
 */
export const DesignedBlock = Node.create<DesignedBlockOptions>({
  name: "designedBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return { words: {} };
  },

  addAttributes() {
    return {
      html: {
        default: "",
        parseHTML: (element) => element.outerHTML,
        rendered: false,
      },
    };
  },

  parseHTML() {
    // Before the paragraph and image rules, so the card is read as one piece, not as text or a bare picture.
    return [{ tag: DESIGNED_BLOCK_SELECTOR, priority: 100 }];
  },

  /** The saved HTML: the card exactly as it was; nothing for a node without one. */
  renderHTML({ node }) {
    return storedRoot(node.attrs.html, DESIGNED_BLOCK_SELECTOR) ?? ["div", {}];
  },

  addNodeView() {
    return (props) => {
      const onEditBanner = this.options.onEditBanner;
      const banner = isBannerHtml(String(props.node.attrs.html ?? ""));
      return blockNodeView(props, {
        label: banner ? (this.options.words.bannerLabel ?? "Banner") : (this.options.words.htmlBlockLabel ?? "Designed block"),
        removeLabel: this.options.words.htmlBlockRemove ?? "Remove",
        edit: banner && onEditBanner ? { label: this.options.words.bannerEdit ?? "Edit text", onEdit: onEditBanner } : undefined,
      });
    };
  },
});

/** Pasted text that is a page or styled markup rather than words. */
export function looksLikeDesignCode(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith("<") || !/<\/[a-z][\w-]*\s*>/i.test(trimmed)) return false;
  return /^<!doctype html|^<html[\s>]|<style[\s>]|<(?:div|aside|section)\b[^>]*\b(?:class|style)=/i.test(trimmed);
}

const DATA_IMAGE = /data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+/g;

/**
 * Pictures embedded in the code (data: addresses, which the sanitiser never
 * keeps) stored like any pasted picture, and their addresses put in place.
 */
async function storeEmbeddedImages(code: string, upload?: (file: File) => Promise<string | null>): Promise<string> {
  if (!upload) return code;
  const found = [...new Set(code.match(DATA_IMAGE) ?? [])];
  let out = code;
  for (const [index, dataUrl] of found.entries()) {
    try {
      const blob = await (await fetch(dataUrl.replace(/\s+/g, ""))).blob();
      const extension = blob.type.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
      const url = await upload(new File([blob], `html-block-${index + 1}.${extension}`, { type: blob.type }));
      if (url) out = out.split(dataUrl).join(url);
    } catch {
      // Left as it is: the block shows without that picture.
    }
  }
  return out;
}

/**
 * "Edit text" on a banner: its lines, its button's words and the page it
 * opens. The banner's design is not touched (withBannerFields).
 */
export function BannerTextDialog({
  open,
  html,
  onApply,
  onClose,
  t,
}: {
  open: boolean;
  /** The banner's stored HTML. */
  html: string;
  onApply: (fields: BannerFields) => void;
  onClose: () => void;
  t: Words;
}) {
  const [fields, setFields] = useState<BannerFields>(() => bannerFields(html) ?? { lines: [], buttonText: "", buttonUrl: "" });
  const id = useId();
  const validUrl = (() => {
    try {
      return /^https?:$/.test(new URL(fields.buttonUrl.trim()).protocol);
    } catch {
      return false;
    }
  })();
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.bannerDialogTitle}</DialogTitle>
          <DialogDescription>{t.bannerDialogHelp}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {fields.lines.map((line, index) => (
            <div key={index} className="grid gap-2">
              <Label htmlFor={`${id}-line-${index}`}>{t.bannerLine.replace("{n}", String(index + 1))}</Label>
              <textarea
                id={`${id}-line-${index}`}
                value={line}
                rows={2}
                maxLength={200}
                onChange={(event) => setFields((current) => ({ ...current, lines: current.lines.map((value, at) => (at === index ? event.target.value : value)) }))}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            </div>
          ))}
          <div className="grid gap-2">
            <Label htmlFor={`${id}-button`}>{t.bannerButtonText}</Label>
            <Input id={`${id}-button`} value={fields.buttonText} maxLength={40} onChange={(event) => setFields((current) => ({ ...current, buttonText: event.target.value }))} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-url`}>{t.bannerButtonUrl}</Label>
            <Input
              id={`${id}-url`}
              type="url"
              inputMode="url"
              spellCheck={false}
              value={fields.buttonUrl}
              aria-invalid={!validUrl}
              onChange={(event) => setFields((current) => ({ ...current, buttonUrl: event.target.value }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t.htmlBlockCancel}
          </Button>
          <Button type="button" onClick={() => onApply(fields)} disabled={!validUrl || !fields.buttonText.trim()}>
            {t.bannerApply}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HtmlBlockDialog({
  open,
  initialCode,
  editing,
  onUploadImage,
  onApply,
  onClose,
  t,
}: {
  open: boolean;
  initialCode: string;
  /** Changing an existing block rather than adding one. */
  editing: boolean;
  onUploadImage?: (file: File) => Promise<string | null>;
  onApply: (html: string) => void;
  onClose: () => void;
  t: Words;
}) {
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const codeId = useId();
  /*
    A callback ref: the dialog mounts its content after it opens, so an effect
    keyed on open could still find no frame.
  */
  const stopFitting = useRef<(() => void) | null>(null);
  const frameRef = useCallback((frame: HTMLIFrameElement | null) => {
    stopFitting.current?.();
    stopFitting.current = frame ? fitFrame(frame) : null;
  }, []);

  // The preview without uploading anything: an embedded picture shows from its data while editing.
  const preview = useMemo(() => {
    if (!code.trim()) return { html: "", droppedRules: 0, embedded: 0 };
    const placeholders = new Map<string, string>();
    let index = 0;
    const withoutData = code.replace(DATA_IMAGE, (match) => {
      const key = `https://embedded.invalid/${(index += 1)}`;
      placeholders.set(key, match);
      return key;
    });
    const converted = convertToHtmlBlock(withoutData);
    let html = converted.html;
    for (const [key, data] of placeholders) html = html.split(key).join(data.replace(/\s+/g, ""));
    return { ...converted, html, embedded: placeholders.size };
  }, [code]);

  async function apply() {
    setBusy(true);
    try {
      const stored = await storeEmbeddedImages(code, onUploadImage);
      const { html } = convertToHtmlBlock(stored);
      if (html) onApply(html);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t.htmlBlockTitle}</DialogTitle>
          <DialogDescription>{t.htmlBlockHelp}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor={codeId}>{t.htmlBlockCode}</Label>
          <textarea
            id={codeId}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            rows={8}
            spellCheck={false}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-medium">{t.htmlBlockPreview}</p>
          <div className="rounded-md border border-input bg-white p-2">
            <iframe
              ref={frameRef}
              sandbox="allow-same-origin"
              title={t.htmlBlockPreview}
              tabIndex={-1}
              className="block w-full border-0"
              style={{ height: 120 }}
              srcDoc={blockFrameDocument(preview.html)}
            />
          </div>
          {code.trim() && !preview.html ? <p className="text-sm text-destructive">{t.htmlBlockEmpty}</p> : null}
          {preview.droppedRules > 0 ? (
            <p className="text-xs text-muted-foreground">{t.htmlBlockDropped.replace("{count}", String(preview.droppedRules))}</p>
          ) : null}
          {preview.embedded > 0 && !onUploadImage ? <p className="text-xs text-muted-foreground">{t.htmlBlockNoUpload}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t.htmlBlockCancel}
          </Button>
          <Button type="button" onClick={() => void apply()} disabled={busy || !preview.html}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {editing ? t.htmlBlockUpdate : t.htmlBlockInsert}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
