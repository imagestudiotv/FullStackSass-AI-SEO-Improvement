/**
 * Errors the public site's error screens catch (app/(marketing)/error.tsx,
 * app/(localized)/[locale]/error.tsx, app/global-error.tsx).
 *
 * STALE PAGES AFTER A DEPLOY (client, 2026-12-08: "/network: Something went
 * wrong", often, in Edge and Opera, no extensions). A tab left open across a
 * deploy still runs the old build; its next navigation asks for script files
 * the new deploy no longer serves, and the failed import lands on an error
 * screen. A fresh load of the page gets the new build and works, so such an
 * error reloads the page by itself - once: a second one within a minute on
 * the same address shows the screen, so a real outage never loops.
 *
 * STILL REPORTED. Next logs an error a boundary caught to the console only,
 * so the screens hand it to window.reportError, where Sentry's handler (or
 * src/instrumentation-client.ts before Sentry is loaded) picks it up. A
 * reload would lose that, so the error is noted in sessionStorage first and
 * reported from the new page (takeReloadedChunkError).
 */

const RELOAD_KEY = "repget:chunk-reload";
/** A second chunk error on the same address within this time is shown, not reloaded. */
export const RELOAD_GUARD_MS = 60_000;

const CHUNK_MESSAGES = [
  /Loading chunk [\w./-]+ failed/i,
  /Loading CSS chunk [\w./-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Failed to load chunk/i,
];

/** Whether an error is a script or style file of the page that could not be loaded. */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return typeof error === "string" && CHUNK_MESSAGES.some((pattern) => pattern.test(error));
  const { name, message } = error as { name?: unknown; message?: unknown };
  if (name === "ChunkLoadError") return true;
  return typeof message === "string" && CHUNK_MESSAGES.some((pattern) => pattern.test(message));
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Noted = { at: number; path: string; message: string; reported: boolean };

function read(store: Store): Noted | null {
  try {
    const value = JSON.parse(store.getItem(RELOAD_KEY) ?? "null") as Noted | null;
    return value && typeof value.at === "number" && typeof value.path === "string" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Reloads the page for a chunk error, unless this address was just reloaded
 * for one. True when the reload was started (the caller shows nothing more).
 */
export function reloadOnceForChunkError(
  error: unknown,
  {
    store = typeof window === "undefined" ? null : window.sessionStorage,
    path = typeof window === "undefined" ? "" : window.location.pathname,
    reload = () => window.location.reload(),
    now = Date.now(),
  }: { store?: Store | null; path?: string; reload?: () => void; now?: number } = {},
): boolean {
  if (!store || !isChunkLoadError(error)) return false;
  try {
    const last = read(store);
    if (last && last.path === path && now - last.at < RELOAD_GUARD_MS) return false;
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    store.setItem(RELOAD_KEY, JSON.stringify({ at: now, path, message: message.slice(0, 500), reported: false } satisfies Noted));
  } catch {
    // No storage (private mode, full): no guard, so no reload.
    return false;
  }
  reload();
  return true;
}

/**
 * The chunk error that made the previous page reload, once, as an Error for
 * Sentry; null when there is none to report.
 */
export function takeReloadedChunkError(store: Store | null = typeof window === "undefined" ? null : window.sessionStorage): Error | null {
  if (!store) return null;
  try {
    const noted = read(store);
    if (!noted || noted.reported) return null;
    store.setItem(RELOAD_KEY, JSON.stringify({ ...noted, reported: true }));
    const error = new Error(`${noted.message} (page reloaded by itself at ${noted.path})`);
    error.name = "ChunkLoadError";
    return error;
  } catch {
    return null;
  }
}

/** Hands an error a boundary caught to the page's error reporting (Sentry). Once per error object. */
const handed = new WeakSet<object>();
export function reportCaughtError(error: unknown): void {
  if (typeof window === "undefined" || typeof window.reportError !== "function") return;
  if (error && typeof error === "object") {
    if (handed.has(error)) return;
    handed.add(error);
  }
  try {
    window.reportError(error);
  } catch {
    // Reporting never breaks the screen.
  }
}
