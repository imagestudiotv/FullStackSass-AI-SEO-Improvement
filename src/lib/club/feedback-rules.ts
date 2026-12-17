/**
 * Profile feedback threads (the design's feedbackBranch / feedbackList),
 * pure: how stored rows become the nested threads the page draws. An item
 * deleted by its author (or removed by an administrator) that still has
 * live replies stays as "Comment removed"; without replies it disappears.
 */

export const FEEDBACK_MAX = 1200;
/** Feedback items one profile may write per UTC day (spam guard, like comments). */
export const FEEDBACK_PER_DAY = 50;
/** Most items read for one profile page. */
export const FEEDBACK_SHOWN = 300;
/** Roots shown in the Overview preview. */
export const FEEDBACK_PREVIEW = 2;

export type FeedbackRow = {
  id: string;
  parentId: string | null;
  body: string;
  createdAt: Date | string;
  /** Deleted by its author or removed by an administrator. */
  gone: boolean;
  upvotes: number;
  upvoted: boolean;
  /** Written by one of the viewer's profiles. */
  /** Written as the profile the viewer acts as. */
  own: boolean;
  /** Written as any of the viewer's profiles: they may delete it. */
  manage?: boolean;
  author: { id: string; handle: string; businessName: string; logoUrl: string | null; rp: number };
};

export type FeedbackNode = FeedbackRow & { children: FeedbackNode[] };

/** The threads in order (roots newest first, replies oldest first), each removed item kept only while it has live replies. */
export function feedbackThreads(rows: FeedbackRow[]): FeedbackNode[] {
  const byId = new Map<string, FeedbackNode>();
  for (const row of rows) byId.set(row.id, { ...row, children: [] });
  const roots: FeedbackNode[] = [];
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    // A parent missing from the list (or the item itself as parent) makes it a root.
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  const time = (value: Date | string) => new Date(value).getTime();
  const seen = new Set<string>();
  // Keeps a node when it is live or has a kept descendant; guards against a cycle.
  const prune = (node: FeedbackNode): FeedbackNode | null => {
    if (seen.has(node.id)) return null;
    seen.add(node.id);
    const children = node.children
      .sort((a, b) => time(a.createdAt) - time(b.createdAt))
      .map(prune)
      .filter((child): child is FeedbackNode => child !== null);
    if (node.gone && children.length === 0) return null;
    return { ...node, body: node.gone ? "" : node.body, upvotes: node.gone ? 0 : node.upvotes, upvoted: node.gone ? false : node.upvoted, children };
  };
  return roots
    .sort((a, b) => time(b.createdAt) - time(a.createdAt))
    .map(prune)
    .filter((node): node is FeedbackNode => node !== null);
}

/** Live items in the threads (the "Feedback (n)" count). */
export function countLive(nodes: FeedbackNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.gone ? 0 : 1) + countLive(node.children), 0);
}
