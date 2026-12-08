import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Daniel, 2026-12-08: "I access from EDGE browser, and Opera browser and it
 * redirects to sign up page ... I want that network be public". A public
 * Network page reached with a session cookie that no longer works shows the
 * public page (the cookie cleared), never the sign-in page; every other page
 * still asks to sign in.
 */

const state = vi.hoisted(() => ({ path: null as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.path ? { "x-repget-path": state.path } : {}) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect:${to}`), { redirectTo: to });
  },
}));

import { GET as signedOut } from "@/app/(marketing)/network/signed-out/route";
import { signInPath } from "@/lib/auth/next";
import { redirectToSignIn } from "@/lib/auth/sign-in-redirect";

import { isSessionCookieName, publicNetworkReturn, publicViewResetHref } from "./member-view";

beforeEach(() => {
  state.path = null;
});

describe("an ended session on a public Network page", () => {
  it("goes back to the public page through the reset, not to sign-in", async () => {
    state.path = "/network/explore?q=photo";
    await expect(redirectToSignIn()).rejects.toMatchObject({ redirectTo: "/network/signed-out?to=%2Fnetwork%2Fexplore%3Fq%3Dphoto" });
    for (const path of ["/network", "/it/network", "/@image-studio", "/post/abc"]) {
      state.path = path;
      await expect(redirectToSignIn()).rejects.toMatchObject({ redirectTo: publicViewResetHref(path) });
    }
  });

  it("still sends the app's own pages to sign-in", async () => {
    for (const path of ["/network/messages", "/network/profile", "/dashboard"]) {
      state.path = path;
      await expect(redirectToSignIn()).rejects.toMatchObject({ redirectTo: signInPath(path) });
    }
  });

  it("names only public Network pages on this site", () => {
    expect(publicNetworkReturn("/network/explore?q=a#x")).toBe("/network/explore?q=a#x");
    for (const bad of [null, "", "//evil.example/network", "https://evil.example/network", "/network/messages", "/\\evil.example/network"]) expect(publicNetworkReturn(bad)).toBeNull();
    expect(isSessionCookieName("better-auth.session_token")).toBe(true);
    expect(isSessionCookieName("__Secure-better-auth.session_data")).toBe(true);
    expect(isSessionCookieName("better-auth-session_token")).toBe(true);
    expect(isSessionCookieName("site")).toBe(false);
    expect(isSessionCookieName("repget_network_ref")).toBe(false);
  });

  it("clears the session cookies, marks the public view for a minute and returns to the page", () => {
    const response = signedOut(
      new NextRequest("https://repget.test/network/signed-out?to=%2Fnetwork%2Fexplore", {
        headers: { cookie: "better-auth.session_token=old; __Secure-better-auth.session_data=x; site=11111111-1111-4111-8111-111111111111" },
      }),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://repget.test/network/explore");
    const set = response.headers.getSetCookie();
    expect(set.find((line) => line.startsWith("better-auth.session_token="))).toMatch(/Max-Age=0/);
    expect(set.find((line) => line.startsWith("__Secure-better-auth.session_data="))).toMatch(/Max-Age=0.*Secure|Secure.*Max-Age=0/);
    expect(set.some((line) => line.startsWith("site="))).toBe(false);
    expect(set.find((line) => line.startsWith("rgn_public=1"))).toMatch(/Max-Age=60/);
  });

  it("never leaves the Network for a crafted return", () => {
    const response = signedOut(new NextRequest("https://repget.test/network/signed-out?to=%2F%2Fevil.example"));
    expect(response.headers.get("location")).toBe("https://repget.test/network");
  });
});
