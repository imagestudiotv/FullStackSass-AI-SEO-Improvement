import { unstable_rethrow } from "next/navigation";

/**
 * A piece of a layout that is nice to have, not needed to use the page: on a
 * failure it is logged and the fallback stands in, so one slow or broken
 * lookup (a badge count, the Network's account items, a cookie) cannot take
 * the whole app shell - and the page in it - down with it.
 *
 * Next's own control-flow throws (redirect, notFound, dynamic rendering
 * bail-outs) are passed through untouched: those are not failures.
 *
 * Only for extras. Session, workspace and website access checks must keep
 * throwing and redirecting as they do (8 Dec: (app)/layout.tsx).
 */
export async function safeSection<T>(label: string, load: () => Promise<T> | T, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[layout] ${label} failed; showing the page without it`, error);
    return fallback;
  }
}
