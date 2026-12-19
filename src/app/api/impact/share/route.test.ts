import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const recordPostShare = vi.hoisted(() => vi.fn(async () => true));
const session = vi.hoisted(() => ({ value: null as { user: { id: string } } | null }));
vi.mock("@/lib/impact/shares", () => ({ recordPostShare }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => session.value }));
vi.mock("@/lib/visitor-key", () => ({ visitorKey: () => "visitor-key" }));

import { POST } from "./route";

const POST_ID = "6f1f4b0e-3a55-4a53-9d2b-0a8c5a1c9d11";
const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new NextRequest("http://localhost/api/impact/share", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36", ...headers } }));

describe("POST /api/impact/share", () => {
  beforeEach(() => {
    recordPostShare.mockReset().mockResolvedValue(true);
    session.value = null;
  });

  it("counts a visitor's and a member's share", async () => {
    expect((await call({ p: POST_ID }, { "sec-fetch-site": "same-origin" })).status).toBe(204);
    expect(recordPostShare).toHaveBeenLastCalledWith({ postId: POST_ID, who: "visitor:visitor-key" });
    session.value = { user: { id: "u1" } };
    await call({ p: POST_ID.toUpperCase() });
    expect(recordPostShare).toHaveBeenLastCalledWith({ postId: POST_ID, who: "account:u1" });
  });

  it("ignores bots, other websites and anything that is not a post", async () => {
    await call({ p: POST_ID }, { "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" });
    await call({ p: POST_ID }, { "sec-fetch-site": "cross-site" });
    for (const body of [{ p: "1" }, { p: 5 }, {}, "not json", "null"]) expect((await call(body)).status).toBe(204);
    expect(recordPostShare).not.toHaveBeenCalled();
  });

  it("answers the same when counting fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    recordPostShare.mockRejectedValue(new Error("no database"));
    expect((await call({ p: POST_ID })).status).toBe(204);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
