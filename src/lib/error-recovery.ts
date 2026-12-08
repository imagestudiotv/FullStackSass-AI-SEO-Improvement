/**
 * Shared by the error screens that sit above a layout ((site)/error.tsx and
 * app/global-error.tsx): try once on their own, then show the screen, and
 * report what happened with the address so the next one can be found.
 *
 * 8 Dec: "Back to app" from Admin into /dashboard?site= sometimes ended on
 * the global "Something went wrong" screen in Firefox with no server error
 * logged - a failure on the client while moving between the admin and app
 * layouts, which no error.tsx below the root could catch.
 */

/** sessionStorage, or anything shaped like it (tests). */
export type RetryStore = Pick<Storage, "getItem" | "setItem">;

/** How long one automatic attempt counts for an address: a second failure inside it shows the screen. */
export const AUTO_RETRY_WINDOW_MS = 60_000;

/**
 * True at most once per address and window: records the attempt and says
 * whether to make it. Without storage (blocked, private mode quirks) there
 * is no way to know about an earlier attempt, so no automatic attempt is
 * made - better the screen than a reload loop.
 */
export function claimAutoRetry(
  store: RetryStore | null | undefined,
  key: string,
  now: number = Date.now(),
  windowMs: number = AUTO_RETRY_WINDOW_MS,
): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(key));
    if (Number.isFinite(last) && last > 0 && now - last < windowMs) return false;
    store.setItem(key, String(now));
    return true;
  } catch {
    return false;
  }
}

/** The page's sessionStorage, or null where it cannot be used. */
export function sessionStore(): RetryStore | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Sends the error to Sentry through the window "error" listener in
 * instrumentation-client.ts (window.reportError fires it; the listener loads
 * the SDK and hands the error over), with where it was caught and the
 * address in the message. Server errors arrive in the browser with a generic
 * message and a digest, so the digest is kept too.
 */
export function reportBoundaryError(where: string, error: unknown, path: string): void {
  const original = error instanceof Error ? error : null;
  const digest = original && "digest" in original && typeof original.digest === "string" ? original.digest : "";
  const detail = original ? `${original.name}: ${original.message}` : String(error);
  const report = new Error(`[${where}] ${path}: ${detail}${digest ? ` (digest ${digest})` : ""}`, { cause: error });
  if (original?.stack) report.stack = `${report.message}\n${original.stack.split("\n").slice(1).join("\n")}`;
  try {
    if (typeof window !== "undefined" && typeof window.reportError === "function") {
      window.reportError(report);
      return;
    }
  } catch {
    // Reporting must never break the error screen itself.
  }
  console.error(report);
}
