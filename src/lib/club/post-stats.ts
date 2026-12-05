// STUB - replaced at integration (the feed stream owns src/lib/club/post-stats.ts; contract in net-gap-contract.md).
import "server-only";

/**
 * Post impressions (how often posts were shown in the feed). The growth
 * stream reads them for the analytics page (Content impressions card, top
 * content's Impressions column); the feed stream records them.
 */
export async function recordPostImpressions(postIds: string[]): Promise<void> {
  void postIds;
}

export async function postImpressions(postIds: string[]): Promise<Map<string, number>> {
  void postIds;
  return new Map();
}

export async function profileImpressions(profileId: string, from: Date | null, to: Date): Promise<number> {
  void profileId;
  void from;
  void to;
  return 0;
}
