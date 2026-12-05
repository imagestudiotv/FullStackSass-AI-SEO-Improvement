import { describe, expect, it } from "vitest";

import { memberViewRoute, memberViewTarget, parseMemberView } from "./member-view";

describe("member view routes", () => {
  it("maps the public Network pages, with and without a language prefix", () => {
    expect(memberViewRoute("/network")).toEqual({ kind: "feed", locale: "en" });
    expect(memberViewRoute("/network/")).toEqual({ kind: "feed", locale: "en" });
    expect(memberViewRoute("/network/explore")).toEqual({ kind: "explore", locale: "en" });
    expect(memberViewRoute("/es/network/trending")).toEqual({ kind: "trending", locale: "es" });
    expect(memberViewRoute("/@northstar-labs")).toEqual({ kind: "profile", locale: "en", handle: "northstar-labs" });
    expect(memberViewRoute("/de/network/u/atlas")).toEqual({ kind: "profile", locale: "de", handle: "atlas" });
    expect(memberViewRoute("/post/abc")).toEqual({ kind: "post", locale: "en", id: "abc" });
  });

  it("leaves everything else alone (app pages, other sites' paths, unknown prefixes)", () => {
    for (const path of ["/network/messages", "/network/pro", "/network/hide/x", "/networking", "/xx/network", "/en/network", "/blog/a", "/post/a/b", "/@"]) {
      expect(memberViewRoute(path)).toBeNull();
    }
  });

  it("round-trips through the internal route", () => {
    for (const path of ["/network", "/ro/network/explore", "/network/trending", "/@a-b", "/post/123"]) {
      const route = memberViewRoute(path)!;
      const [, , lang, ...rest] = memberViewTarget(route).split("/");
      expect(parseMemberView(lang, rest)).toEqual(route);
    }
    expect(parseMemberView("xx", [])).toBeNull();
    expect(parseMemberView("en", ["messages"])).toBeNull();
  });
});
