import { describe, expect, it } from "vitest";

import { cleanSuccessStory } from "./clean";
import type { SuccessStoryInput } from "./fields";

const story = (bodyHtml: string) =>
  cleanSuccessStory({
    name: "Dumitru Culiuc",
    title: "A story",
    summary: "Short summary",
    websiteUrl: "https://dumitruculiuc.com/",
    bodyHtml,
    metrics: [],
  } as unknown as SuccessStoryInput);

describe("success story links (Daniel, 10 Dec 2026: all links dofollow)", () => {
  it("keeps outside links followed, as the blog does", () => {
    const { bodyHtml } = story('<p><a href="https://dumitruculiuc.com/blog">blog</a></p>');
    expect(bodyHtml).toContain('href="https://dumitruculiuc.com/blog"');
    expect(bodyHtml).not.toMatch(/nofollow/);
  });
});
