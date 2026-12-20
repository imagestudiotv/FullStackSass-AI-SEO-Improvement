"use client";

/** Tells the server an article was opened from a report or the dashboard (app/api/impact/click). Never waited for: the link opens either way. */
export function countArticleOpen(publicationId: string, from: "report" | "workspace"): void {
  const url = "/api/impact/click";
  const body = JSON.stringify({ p: publicationId, s: from });
  try {
    if (!navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) void fetch(url, { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {
    // Not counted; the article opens.
  }
}
