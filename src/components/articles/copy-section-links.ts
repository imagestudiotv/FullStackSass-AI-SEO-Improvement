import type { ClipboardEvent } from "react";

/**
 * onCopy for an element that draws an article only to read it (the customer's
 * Preview, the admin's review). A browser writes every address out in full
 * when text is copied, so the contents list's "#prices" would arrive in
 * WordPress as RepGet's own page with "#prices" behind it. Here the copied
 * HTML is the article's own, whose links are as stored.
 *
 * Only when the selection holds such a link, and nothing from outside the
 * article: any other copy is the browser's.
 */
export function copyWithSectionLinks(event: ClipboardEvent<HTMLElement>): void {
  const article = event.currentTarget;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
  const selected = selection.getRangeAt(0);

  // A triple click on the last paragraph ends the selection just past the article: cut it to the article.
  const range = selected.cloneRange();
  if (!article.contains(range.startContainer)) range.setStart(article, 0);
  if (!article.contains(range.endContainer)) range.setEnd(article, article.childNodes.length);
  if (range.toString().trim() !== selected.toString().trim()) return;

  let copied: DocumentFragment | Element = range.cloneContents();
  // The elements around a selection inside one of them (a link's words, two items of a list), up to the article.
  const common = range.commonAncestorContainer;
  let around = common instanceof Element ? common : common.parentElement;
  while (around && around !== article) {
    const copy = around.cloneNode(false) as Element;
    copy.append(copied);
    copied = copy;
    around = around.parentElement;
  }
  const holder = document.createElement("div");
  holder.append(copied);
  if (!holder.querySelector('a[href^="#"]')) return;

  event.clipboardData.setData("text/html", holder.innerHTML);
  event.clipboardData.setData("text/plain", selection.toString());
  event.preventDefault();
}
