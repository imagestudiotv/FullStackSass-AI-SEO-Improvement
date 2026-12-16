import { afterEach, expect, it, vi } from "vitest";

import { copyArticle } from "./copy-article";

/** The article is copied from the download route: its body, and nothing else that answers there. */
class FakeItem {
  constructor(readonly parts: Record<string, Promise<Blob>>) {}
}

function browser(answer: { ok: boolean; redirected: boolean }) {
  const copied: Record<string, string> = {};
  vi.stubGlobal("ClipboardItem", FakeItem);
  vi.stubGlobal("navigator", {
    clipboard: {
      write: async ([item]: FakeItem[]) => {
        for (const [type, blob] of Object.entries(item.parts)) copied[type] = await (await blob).text();
      },
    },
  });
  vi.stubGlobal("fetch", async (href: string) => ({ ...answer, text: async () => (href.endsWith("?format=md") ? "# Chairs" : "<html><head><title>Chairs</title></head><body>\n<h1>Chairs</h1>\n</body></html>") }));
  return copied;
}

afterEach(() => vi.unstubAllGlobals());

it("copies the body as formatted text and Markdown as plain text", async () => {
  const copied = browser({ ok: true, redirected: false });
  expect(await copyArticle("/download")).toBe(true);
  expect(copied).toEqual({ "text/html": "<h1>Chairs</h1>", "text/plain": "# Chairs" });
});

it("copies nothing when the article is refused, the reader is sent to sign in, or the browser cannot copy", async () => {
  for (const answer of [{ ok: false, redirected: false }, { ok: true, redirected: true }]) {
    const copied = browser(answer);
    expect(await copyArticle("/download")).toBe(false);
    expect(copied).toEqual({});
  }
  vi.unstubAllGlobals();
  expect(await copyArticle("/download")).toBe(false);
});
