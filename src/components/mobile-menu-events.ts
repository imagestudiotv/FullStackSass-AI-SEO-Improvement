"use client";

import { useEffect } from "react";

/**
 * "More" in the phone's bottom bar (components/app-bottom-nav.tsx) opens the
 * menu drawer that the header's menu button opens (components/mobile-nav.tsx).
 * The two sit in different parts of the server-rendered layout, so the bar
 * asks with a window event rather than sharing state through a provider.
 */
export const OPEN_MOBILE_MENU_EVENT = "repget:open-mobile-menu";

export function openMobileMenu(): void {
  window.dispatchEvent(new Event(OPEN_MOBILE_MENU_EVENT));
}

/** Calls `open` whenever something asks for the menu drawer. */
export function useOpenMobileMenuRequest(open: () => void): void {
  useEffect(() => {
    window.addEventListener(OPEN_MOBILE_MENU_EVENT, open);
    return () => window.removeEventListener(OPEN_MOBILE_MENU_EVENT, open);
  }, [open]);
}
