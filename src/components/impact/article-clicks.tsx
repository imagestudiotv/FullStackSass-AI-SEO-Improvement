"use client";

import { useEffect } from "react";

import type { ReportRow } from "@/lib/impact/calc";
import { countArticleOpen } from "@/lib/impact/click-beacon";

/**
 * Counts the articles opened from a report ("Link clicks" in its owner's
 * dashboard). It listens on the page instead of on every link, so the parts
 * that draw the links stay plain.
 */
export function ArticleClicks({ rows }: { rows: readonly Pick<ReportRow, "id" | "url">[] }) {
  useEffect(() => {
    const ids = new Map(rows.flatMap((row) => (row.url ? [[row.url, row.id] as const] : [])));
    const count = (event: MouseEvent) => {
      // The middle button opens a new tab; the right one only a menu.
      if (event.type === "auxclick" && event.button !== 1) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const id = link ? ids.get(link.getAttribute("href") ?? "") : undefined;
      if (id) countArticleOpen(id, "report");
    };
    document.addEventListener("click", count);
    document.addEventListener("auxclick", count);
    return () => {
      document.removeEventListener("click", count);
      document.removeEventListener("auxclick", count);
    };
  }, [rows]);
  return null;
}
