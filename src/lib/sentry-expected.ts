import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Errors that are the app working as intended, not failures, so they are
 * never sent to Sentry from the server.
 *
 *  - NotAdminError (lib/admin/guard.ts): someone who is not an admin opened
 *    /admin/... and got the 404 they should. The admin layout turns it into
 *    notFound(), but each admin page checks too, and Next renders the page
 *    alongside the layout, so the page's own throw reached onRequestError
 *    and showed up as "NotAdminError: Not found" (Sentry, 10 Dec).
 *
 * Matched by the exception's type (the error's name), which is all an event
 * keeps of the class.
 */
const EXPECTED_ERROR_TYPES = new Set(["NotAdminError"]);

/** Sentry's beforeSend for the server and edge: null drops the event. */
export function dropExpectedErrors(event: ErrorEvent): ErrorEvent | null {
  const types = event.exception?.values?.map((value) => value.type) ?? [];
  return types.some((type) => type !== undefined && EXPECTED_ERROR_TYPES.has(type)) ? null : event;
}
