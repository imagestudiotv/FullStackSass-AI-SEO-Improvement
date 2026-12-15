import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const menu = vi.hoisted(() => ({ props: [] as { open?: boolean; onOpenChange?: unknown }[] }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/notifications/actions", () => ({ listNotifications: vi.fn(), markAllRead: vi.fn(), markRead: vi.fn() }));
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: (props: { open?: boolean; onOpenChange?: unknown; children: ReactNode }) => {
    menu.props.push({ open: props.open, onOpenChange: props.onOpenChange });
    return createElement("div", { "data-menu": props.open ? "open" : "closed" }, props.children);
  },
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => children,
  DropdownMenuContent: () => null,
}));

import { NotificationBell } from "./notification-bell";

/**
 * Tester, 2026-12-15: the panel stayed open over the page a notification had
 * just opened. Its rows are plain buttons, which do not close a menu, so the
 * bell holds the open state itself and closes it on a row's click.
 */
describe("the notification bell", () => {
  it("holds the menu's open state, starting closed", () => {
    const html = renderToStaticMarkup(createElement(NotificationBell, { initialUnread: 2 }));
    expect(menu.props.at(-1)?.open).toBe(false);
    expect(typeof menu.props.at(-1)?.onOpenChange).toBe("function");
    expect(html).toContain('data-menu="closed"');
    expect(html).toContain('aria-label="Notifications, 2 unread"');
  });
});
