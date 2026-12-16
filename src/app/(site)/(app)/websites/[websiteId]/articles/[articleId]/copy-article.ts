/**
 * Copies the article as the download route serves it (download/route.ts): the
 * saved, releasable text, so nothing can be copied here that could not be
 * downloaded. As formatted text for a website's editor, and as Markdown for
 * one that takes plain text.
 *
 * The copy is asked for inside the click with the text still to come (a
 * ClipboardItem holding promises), as in lib/copy-text.ts: after the request
 * the browser no longer counts the click. False when it did not work.
 */
export async function copyArticle(downloadHref: string): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  const part = (href: string, type: string, pick: (text: string) => string) => {
    const blob = read(href).then((text) => new Blob([pick(text)], { type }));
    // Handled here too: a refusal must not surface as an unhandled rejection.
    blob.catch(() => {});
    return blob;
  };
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": part(downloadHref, "text/html", bodyOf),
        "text/plain": part(`${downloadHref}?format=md`, "text/plain", (text) => text),
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

async function read(href: string): Promise<string> {
  const response = await fetch(href);
  // A signed-out reader is sent to the sign-in page, which answers 200: never copied as the article.
  if (!response.ok || response.redirected) throw new Error("not available");
  return response.text();
}

/** The article without the file's head, whose title some editors would paste as text. */
export function bodyOf(html: string): string {
  const start = html.indexOf("<body>");
  const end = html.lastIndexOf("</body>");
  return start >= 0 && end > start ? html.slice(start + "<body>".length, end).trim() : html;
}
