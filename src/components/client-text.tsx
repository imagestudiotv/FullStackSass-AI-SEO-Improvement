"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Text that depends on the reader's clock or time zone (a message's time, a
 * conversation's date), worked out in the browser only.
 *
 * Formatted during the server render it came out in the server's zone (UTC),
 * and suppressHydrationWarning kept that text after hydration: a customer in
 * Italy saw "01:55 AM" for a message sent at 03:55. Empty on the server and in
 * the first client pass, then the local text; on client navigation it renders
 * straight away.
 */
export function ClientText({ children }: { children: () => string }) {
  const browser = useSyncExternalStore(subscribe, () => true, () => false);
  return browser ? children() : null;
}
