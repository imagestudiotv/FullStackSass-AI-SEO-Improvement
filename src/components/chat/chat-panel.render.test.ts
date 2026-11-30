import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CHAT_COPY } from "@/lib/i18n/chat";

vi.mock("@/lib/chat/actions", () => ({
  cancelChatAction: vi.fn(),
  confirmChatAction: vi.fn(),
  deleteChatThread: vi.fn(),
  loadChatThread: vi.fn(),
  sendChatMessage: vi.fn(),
}));

const { ChatPanel } = await import("./chat-panel");

/**
 * The Copilot header on a 390px phone (live test 2026-11-29): the Spanish
 * "Conversaciones anteriores" and "Nueva conversación" made the row 404px.
 * The labels hide below sm, as Send's does, and the buttons keep their names.
 */
describe("ChatPanel header", () => {
  it("keeps History and New chat to icons on a phone, still named", () => {
    const t = CHAT_COPY.es;
    const html = renderToStaticMarkup(
      createElement(ChatPanel, {
        websiteId: "site-1",
        canUse: true,
        locale: "es",
        t,
        creditsCount: "1 crédito|{count} créditos",
        freePerDay: 5,
        initialFreeLeft: 5,
        prices: { chat_message: 1, audit_rerun: 5, video_post: 1, video_ideas: 1 },
        initialThreads: [],
      }),
    );
    for (const label of [t.history, t.newChat]) {
      expect(html).toContain(`aria-label="${label}"`);
      expect(html).toContain(`title="${label}"`);
      expect(html).toContain(`<span class="hidden sm:inline">${label}</span>`);
    }
    expect(html).toContain('class="flex flex-wrap items-center gap-2"');
  });
});
