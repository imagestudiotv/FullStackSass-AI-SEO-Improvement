import { describe, expect, it } from "vitest";

import { meetNeighbour, readSkipped } from "./meet-rules";

const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("Meet Businesses: the next one", () => {
  it("goes round at both ends", () => {
    expect(meetNeighbour(items, "a", 1)).toBe("b");
    expect(meetNeighbour(items, "c", 1)).toBe("a");
    expect(meetNeighbour(items, "a", -1)).toBe("c");
  });

  it("starts again at the first when the current one is gone, and stops when none is left", () => {
    expect(meetNeighbour(items, "skipped", 1)).toBe("a");
    expect(meetNeighbour(items, null, -1)).toBe("a");
    expect(meetNeighbour([{ id: "a" }], "a", 1)).toBe("a");
    expect(meetNeighbour([], "a", 1)).toBeNull();
  });
});

describe("Meet Businesses: skipped for this visit", () => {
  it("reads the browser tab's list and nothing else", () => {
    expect(readSkipped('["a","b"]')).toEqual(["a", "b"]);
    expect(readSkipped('["a",3,null]')).toEqual(["a"]);
    for (const raw of [null, "", "not json", '{"a":1}']) expect(readSkipped(raw)).toEqual([]);
    expect(readSkipped(JSON.stringify(Array.from({ length: 700 }, (_, n) => `id-${n}`)))).toHaveLength(500);
  });
});
