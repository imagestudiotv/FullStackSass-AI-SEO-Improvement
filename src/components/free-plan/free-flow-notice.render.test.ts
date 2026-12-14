import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";

/**
 * The dashboard notice and the top bar's "Unlock the full power" for the
 * Free 3-article flow (Daniel, 12 Dec 2026).
 */

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, className }, children),
}));
vi.mock("@/lib/plans/free-plan-actions", () => ({ recordUpgradeClickAction: vi.fn() }));
const server = vi.hoisted(() => ({ readFreeFlow: vi.fn(), nextLockedTopic: vi.fn(), lockedTopicCount: vi.fn() }));
vi.mock("@/lib/plans/free-flow-server", () => server);

import { FreeFlowNoticeView, freeFlowNoticeState } from "./free-flow-notice";
import { FreeUnlockHeader } from "./free-unlock-header";
import { UnlockHeaderButton } from "./unlock-dialog";

const copy = DEC12_S2_COPY.en;
const article = (id: string, title: string) => ({ id, title, createdAt: new Date(), live: false, liveAt: null });

beforeEach(() => {
  server.readFreeFlow.mockReset();
  server.nextLockedTopic.mockReset();
  server.lockedTopicCount.mockReset();
});

describe("the dashboard notice", () => {
  it("asks to publish the waiting article, with a button to its page (paste your link)", () => {
    const html = renderToStaticMarkup(createElement(FreeFlowNoticeView, { state: { kind: "waiting", title: "My article", articleId: "a1" }, websiteId: "w1", copy: copy.notice }));
    expect(html).toContain(copy.notice.waitingTitle);
    expect(html).toContain("My article");
    expect(html).toContain('href="/websites/w1/articles/a1#live-link-heading"');
  });

  it("says Tomorrow's article and links to the plans once the free articles are written", () => {
    const html = renderToStaticMarkup(createElement(FreeFlowNoticeView, { state: { kind: "locked", title: "Next topic" }, websiteId: "w1", copy: copy.notice }));
    expect(html).toContain("Next topic");
    expect(html).toContain('href="/billing?site=w1#plan"');
    expect(html).toContain(copy.notice.lockedCta);
  });

  it("reads the state: waiting, tomorrow, the waiting one even when used up, else the next locked topic", async () => {
    server.readFreeFlow.mockResolvedValueOnce(null);
    expect(await freeFlowNoticeState("w1")).toBeNull();

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "open", written: 1 }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toBeNull();

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "waiting", written: 1, article: article("a1", "One"), inProgress: 0 }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toEqual({ kind: "waiting", title: "One", articleId: "a1" });

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "tomorrow", written: 2, article: article("a2", "Two") }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toEqual({ kind: "tomorrow", title: "Two" });

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "used_up", written: 3, last: article("a3", "Three"), waiting: article("a3", "Three"), inProgress: 0 }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toEqual({ kind: "waiting", title: "Three", articleId: "a3" });

    // While one is being written there is nothing to say yet: no early "Tomorrow's article".
    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "waiting", written: 1, article: null, inProgress: 1 }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toBeNull();
    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "used_up", written: 3, last: article("a2", "Two"), waiting: null, inProgress: 1 }, articles: [] });
    expect(await freeFlowNoticeState("w1")).toBeNull();

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "used_up", written: 3, last: article("a3", "Three"), waiting: null, inProgress: 0 }, articles: [] });
    server.nextLockedTopic.mockResolvedValueOnce({ id: "c9", title: "Locked topic", scheduledFor: null });
    expect(await freeFlowNoticeState("w1")).toEqual({ kind: "locked", title: "Locked topic" });
    expect(server.nextLockedTopic).toHaveBeenCalledWith("w1", 3);
  });
});

describe("Unlock the full power (top bar)", () => {
  it("renders the button with its full and short label; the dialog stays closed", () => {
    const html = renderToStaticMarkup(createElement(UnlockHeaderButton, { copy: copy.dialog, websiteId: "w1", slots: 3, lockedCount: 27, locale: "en" }));
    expect(html).toContain(copy.dialog.headerFull);
    expect(html).toContain(copy.dialog.headerShort);
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('role="dialog"');
  });

  it("shows only for a website in the flow, and never breaks the shell", async () => {
    server.readFreeFlow.mockResolvedValueOnce(null);
    expect(await FreeUnlockHeader({ websiteId: "w1", locale: "en" })).toBeNull();

    vi.spyOn(console, "error").mockImplementation(() => {});
    server.readFreeFlow.mockRejectedValueOnce(new Error("database down"));
    expect(await FreeUnlockHeader({ websiteId: "w1", locale: "en" })).toBeNull();

    server.readFreeFlow.mockResolvedValueOnce({ state: { kind: "used_up", written: 3, last: null, waiting: null }, articles: [] });
    server.lockedTopicCount.mockResolvedValueOnce(27);
    const element = await FreeUnlockHeader({ websiteId: "w1", locale: "en" });
    expect(element).not.toBeNull();
    expect(server.lockedTopicCount).toHaveBeenCalledWith("w1", 3);
  });
});
