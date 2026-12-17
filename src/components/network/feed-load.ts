"use server";

import type { ReactNode } from "react";

import { feedPath } from "@/lib/club/links";
import { readFeedFilter } from "@/lib/club/post-kinds";
import { FEED_BATCH } from "@/lib/club/post-rules";
import { loadViewer } from "@/lib/club/viewer";
import { isLocale } from "@/lib/i18n/config";

import { feedBatch } from "./feed-items";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The feed's infinite scroll (design loadFeedBatch: 5 more at a time): the
 * next batch rendered on the server, with the same cards, ads and counts as
 * the first page (feed-items.tsx).
 */
export async function loadFeedAction(input: { locale: string; sort: string; topic: string; filter?: string; offset: number; /** The sponsored post above the stream, which it leaves out. */ skip?: string | null }): Promise<{ nodes: ReactNode; count: number; more: boolean }> {
  const locale = isLocale(input.locale) ? input.locale : "en";
  const sort = input.sort === "latest" ? "latest" : "recommended";
  const topic = String(input.topic ?? "").replace(/^#/, "").slice(0, 30) || null;
  const asked = readFeedFilter(input.filter);
  const filter = asked === "businesses" ? "all" : asked;
  const offset = Math.max(0, Math.floor(Number(input.offset) || 0));
  const skip = UUID.test(String(input.skip ?? "")) ? String(input.skip) : null;
  const viewer = await loadViewer();
  const here = feedPath(locale, { sort: sort === "latest" ? "latest" : undefined, topic: topic ?? undefined, filter: filter === "all" ? undefined : filter });
  const batch = await feedBatch({ locale, viewer, sort, topic, filter, skip, offset, limit: FEED_BATCH, here });
  return { nodes: batch.nodes, count: batch.count, more: batch.more };
}
