"use client";

/**
 * Tells the server a Network post was shared (app/api/impact/share). Sent
 * beside the share itself and never waited for: counting must not get in the
 * way of it.
 */
export function countPostShare(postId: string): void {
  const url = "/api/impact/share";
  const body = JSON.stringify({ p: postId });
  try {
    if (!navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) void fetch(url, { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {
    // Not counted; the share went through.
  }
}
