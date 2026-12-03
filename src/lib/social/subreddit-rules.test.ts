import { describe, expect, it, vi } from "vitest";

import { classifyRules, fetchSubredditRules, REDDIT_USER_AGENT, rulesForSubreddits, skipsReplies } from "./subreddit-rules";

/** A subreddit's public rules, read before a reply is suggested there. Every request is stubbed. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=UTF-8" } });

describe("classifyRules", () => {
  it("reads self-promotion, links and AI bans from titles and descriptions", () => {
    expect(classifyRules("a", [{ short_name: "No self-promotion" }])).toMatchObject({ forbidsPromotion: true, forbidsLinks: false, forbidsAi: false });
    expect(classifyRules("a", [{ short_name: "Rule 3", description: "No advertising of products or services." }]).forbidsPromotion).toBe(true);
    expect(classifyRules("a", [{ short_name: "No links", description: "Posts with external links are removed." }]).forbidsLinks).toBe(true);
    expect(classifyRules("a", [{ short_name: "No AI-generated content" }]).forbidsAi).toBe(true);
    expect(classifyRules("a", [{ short_name: "No ChatGPT answers" }]).forbidsAi).toBe(true);
  });

  it("lets ordinary rules through, keeping their titles for the writer", () => {
    const rules = classifyRules("photography", [{ short_name: "Be civil", description: "No personal attacks or spam." }, { short_name: "Stay on topic" }]);
    expect(rules).toEqual({ name: "photography", rules: ["Be civil", "Stay on topic"], forbidsPromotion: false, forbidsLinks: false, forbidsAi: false });
    expect(skipsReplies(rules)).toBe(false);
    expect(skipsReplies(null)).toBe(false);
    expect(skipsReplies({ ...rules, forbidsLinks: true })).toBe(true);
  });
});

describe("fetchSubredditRules", () => {
  it("reads the public rules address with a descriptive User-Agent", async () => {
    const http = vi.fn(async () => json({ rules: [{ short_name: "No self promotion", description: "" }] }));
    const rules = await fetchSubredditRules("weddingplanning", http);
    expect(rules).toMatchObject({ name: "weddingplanning", forbidsPromotion: true });
    const [url, init] = http.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://www.reddit.com/r/weddingplanning/about/rules.json");
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe(REDDIT_USER_AGENT);
    expect(init.method ?? "GET").toBe("GET");
  });

  it("gives null - nothing assumed - when Reddit refuses, sends HTML, or the name is not a subreddit's", async () => {
    expect(await fetchSubredditRules("photography", vi.fn(async () => json({ message: "Forbidden" }, 403)))).toBeNull();
    expect(await fetchSubredditRules("photography", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))).toBeNull();
    expect(await fetchSubredditRules("photography", vi.fn(async () => Promise.reject(new Error("timeout"))))).toBeNull();
    const http = vi.fn();
    expect(await fetchSubredditRules("../../api/v1/me", http)).toBeNull();
    expect(http).not.toHaveBeenCalled();
  });
});

describe("rulesForSubreddits", () => {
  it("reads each subreddit once, by lower-case name", async () => {
    const read = vi.fn(async (name: string) => classifyRules(name, []));
    const map = await rulesForSubreddits(["Photography", "photography", "weddingplanning", "bad name"], read);
    expect(read).toHaveBeenCalledTimes(2);
    expect([...map.keys()].sort()).toEqual(["photography", "weddingplanning"]);
  });
});
