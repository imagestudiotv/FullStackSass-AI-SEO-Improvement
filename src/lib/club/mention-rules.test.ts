import { describe, expect, it } from "vitest";

import { textPieces } from "./linkify";
import {
  decodeMentions,
  encodeMentions,
  insertMention,
  mentionIds,
  mentionPieces,
  mentionQuery,
  mentionsInText,
  mentionsToPlain,
  mentionToken,
  MENTIONS_MAX,
  rewriteMentions,
} from "./mention-rules";
import { postTopics, previewCut } from "./post-rules";
import { postTitle } from "./shell-rules";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("@mention tokens (22 Dec 2026)", () => {
  it("are written with the id and read back, names cleaned", () => {
    expect(mentionToken({ id: A.toUpperCase(), name: " Image [Studio]\n" })).toBe(`@[Image Studio](${A})`);
    const text = `Thanks @[Image Studio](${A}) and @[Bakery Co](${B}), again @[Image Studio](${A})!`;
    expect(mentionPieces(text)).toEqual([
      { kind: "text", text: "Thanks " },
      { kind: "mention", name: "Image Studio", id: A },
      { kind: "text", text: " and " },
      { kind: "mention", name: "Bakery Co", id: B },
      { kind: "text", text: ", again " },
      { kind: "mention", name: "Image Studio", id: A },
      { kind: "text", text: "!" },
    ]);
    expect(mentionIds(text)).toEqual([A, B]);
    expect(mentionsToPlain(text)).toBe("Thanks @Image Studio and @Bakery Co, again @Image Studio!");
  });

  it("leave an e-mail, a bare @word and a broken token as text", () => {
    expect(mentionIds("mail me at a@b.com or @someone, @[x](not-an-id)")).toEqual([]);
  });

  it("are one piece for the text renderer: no link or hashtag inside", () => {
    const pieces = textPieces(`Hi @[shop.example #best](${A}) see shop.com #news`);
    expect(pieces[1]).toEqual({ kind: "mention", text: "shop.example #best", id: A });
    expect(pieces.filter((piece) => piece.kind === "link")).toHaveLength(1);
    expect(postTopics(`@[Shop #best](${A}) #news`)).toEqual(["news"]);
  });

  it("are never cut in two by See more", () => {
    const token = mentionToken({ id: A, name: "Image Studio" });
    const text = `${"word ".repeat(47)}${token} ${"more ".repeat(20)}`;
    const cut = previewCut(text)!;
    const start = text.indexOf(token);
    expect(cut <= start || cut >= start + token.length).toBe(true);
  });

  it("show as @name in search rows", () => {
    expect(postTitle(`Shot with @[Image Studio](${A}) today`)).toBe("Shot with @Image Studio today");
  });
});

describe("the text box's mentions", () => {
  it("turn the chosen @names into tokens, longest first, whole words only", () => {
    const chosen = [
      { id: A, name: "Image Studio" },
      { id: B, name: "Image Studio Pro" },
    ];
    expect(encodeMentions("@Image Studio Pro and @Image Studio, not @Image Studios", chosen)).toBe(`@[Image Studio Pro](${B}) and @[Image Studio](${A}), not @Image Studios`);
    expect(encodeMentions("no mention here", chosen)).toBe("no mention here");
    // Encoding twice changes nothing.
    const once = encodeMentions("Hi @Image Studio", chosen);
    expect(encodeMentions(once, chosen)).toBe(once);
  });

  it("come back for an edit", () => {
    const stored = `Hi @[Image Studio](${A}) and @[Image Studio](${A})`;
    expect(decodeMentions(stored)).toEqual({ text: "Hi @Image Studio and @Image Studio", mentions: [{ id: A, name: "Image Studio" }] });
    const back = decodeMentions(stored);
    expect(encodeMentions(back.text, back.mentions)).toBe(stored);
  });

  it("drop a mention whose @name was deleted from the text", () => {
    const chosen = [
      { id: A, name: "Image Studio" },
      { id: B, name: "Bakery" },
    ];
    expect(mentionsInText("Thanks @Bakery", chosen)).toEqual([{ id: B, name: "Bakery" }]);
  });

  it("find the @name being typed before the caret", () => {
    expect(mentionQuery("Hello @ima", 10)).toEqual({ start: 6, query: "ima" });
    expect(mentionQuery("@Image Stu", 10)).toEqual({ start: 0, query: "Image Stu" });
    expect(mentionQuery("(@ab", 4)).toEqual({ start: 1, query: "ab" });
    expect(mentionQuery("Hello @", 7)).toBeNull();
    expect(mentionQuery("mail a@b", 8)).toBeNull();
    expect(mentionQuery("@one two three four", 19)).toBeNull();
    expect(mentionQuery("@ab\ncd", 6)).toBeNull();
    expect(mentionQuery("Hello @ima and more", 8)).toEqual({ start: 6, query: "i" });
  });

  it("insert the chosen name and move the caret after it", () => {
    expect(insertMention("Hi @ima there", 3, 7, "Image Studio")).toEqual({ text: "Hi @Image Studio there", caret: 17 });
    expect(insertMention("@ima", 0, 4, "Image Studio")).toEqual({ text: "@Image Studio ", caret: 14 });
  });
});

describe("the server's rewrite", () => {
  it("uses the real names, keeps only known profiles and at most MENTIONS_MAX", () => {
    const names = new Map([[A, "Image Studio"]]);
    expect(rewriteMentions(`@[Apple](${A}) @[Ghost](${B})`, (key) => names.get(key) ?? null)).toBe(`@[Image Studio](${A}) @Ghost`);
    const many = Array.from({ length: MENTIONS_MAX + 2 }, (_, n) => mentionToken({ id: id(n), name: `B${n}` })).join(" ");
    const kept = rewriteMentions(`${many} ${mentionToken({ id: id(0), name: "B0" })}`, (key) => `Name ${key.slice(-2)}`);
    expect(mentionIds(kept)).toHaveLength(MENTIONS_MAX);
    // The same business again is no extra mention.
    expect(kept.endsWith(mentionToken({ id: id(0), name: "Name 00" }))).toBe(true);
    expect(kept).toContain("@B10");
  });
});
