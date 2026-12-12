/**
 * Backlink matching v2: the hard rules. A candidate that breaks one is shown
 * blocked, whatever it scores. While the switch is on, swap, loop, cap and
 * repeat_host are also enforced inside every placement transaction - the
 * manual "Place link" form as much as the one-click - under a per-host lock
 * (lib/backlinks/v2/guard.ts, called by lib/backlinks/managed.ts). The
 * one-click also refuses article_full and the profile blocks; the manual
 * form keeps its own per-article maximum.
 *
 *   swap        - no link A -> B when B -> A exists, at any time. Mutual links
 *                 are what search engines discount first.
 *   loop        - no indirect loop: A -> B is refused when B already reaches
 *                 A through 2 or 3 links (B -> C -> A, B -> C -> D -> A)
 *                 placed within LOOP_WINDOW_DAYS. The chain of length 1 is
 *                 the swap above.
 *   cap         - a host gives at most the administrators' monthly number of
 *                 links (lib/backlinks/v2/settings.ts).
 *   repeat_host - the same receiving website is not linked from the same host
 *                 twice within DIVERSITY_WINDOW_DAYS: links spread across
 *                 hosts.
 *   article_full- at most MAX_PARTNER_LINKS_PER_ARTICLE partner links in one
 *                 article.
 *
 * Pure: the link graph is passed in (lib/backlinks/v2/review.ts reads it).
 */

/** One existing link: `host` links to `target` (website ids). Withdrawn ("cancelled") placements are not links. */
export type LinkEdge = { host: string; target: string; at: Date };

export const LOOP_WINDOW_DAYS = 90;
export const DIVERSITY_WINDOW_DAYS = 180;
/** v2 places at most this many partner links in one article (the manual form keeps its own maximum). */
export const MAX_PARTNER_LINKS_PER_ARTICLE = 2;

export type BlockReason =
  | "swap"
  | "loop"
  | "cap"
  | "repeat_host"
  | "article_full"
  | "host_ineligible"
  | "target_ineligible"
  | "language"
  | "not_related"
  | "already_linked"
  | "min_authority"
  | "no_credits"
  | "no_anchor"
  | "no_profile";

/** For the admin screens. */
export const BLOCK_TEXT: Record<BlockReason, string> = {
  swap: "Already links the other way (link swap)",
  loop: `Would close a link loop (within ${LOOP_WINDOW_DAYS} days)`,
  cap: "Host reached its monthly link cap",
  repeat_host: `Already linked from this website in the last ${DIVERSITY_WINDOW_DAYS} days`,
  article_full: `Article already has ${MAX_PARTNER_LINKS_PER_ARTICLE} partner links`,
  host_ineligible: "This website is not eligible to host",
  target_ineligible: "Not eligible for v2 matching",
  language: "Different language",
  not_related: "Not in a related field",
  already_linked: "Already linked in this article",
  min_authority: "Wants a higher Domain Authority source",
  no_credits: "Not enough credits",
  no_anchor: "No natural place for the link in this article",
  no_profile: "No v2 profile yet - recompute profiles in Operations",
};

const DAY_MS = 86_400_000;
const within = (edge: LinkEdge, days: number, now: Date) => now.getTime() - edge.at.getTime() <= days * DAY_MS;

/** Whether `target` already links to `host` (ever): placing host -> target would be a swap. */
export function isSwap(edges: readonly LinkEdge[], host: string, target: string): boolean {
  return edges.some((edge) => edge.host === target && edge.target === host);
}

/**
 * The chain by which `target` already reaches `host` in 2 or 3 links placed
 * within LOOP_WINDOW_DAYS ([target, ..., host]), or null. Breadth-first, so
 * the shortest chain is returned; deterministic (edges are walked in order).
 */
export function loopPath(edges: readonly LinkEdge[], host: string, target: string, now: Date = new Date()): string[] | null {
  const recent = edges.filter((edge) => within(edge, LOOP_WINDOW_DAYS, now));
  const next = new Map<string, string[]>();
  for (const edge of recent) {
    const list = next.get(edge.host) ?? [];
    if (!list.includes(edge.target)) list.push(edge.target);
    next.set(edge.host, list);
  }
  let frontier: string[][] = [[target]];
  for (let hops = 1; hops <= 3; hops++) {
    const grown: string[][] = [];
    for (const path of frontier) {
      for (const step of next.get(path[path.length - 1]) ?? []) {
        if (path.includes(step)) continue;
        const extended = [...path, step];
        if (step === host) {
          if (hops >= 2) return extended;
          continue;
        }
        grown.push(extended);
      }
    }
    frontier = grown;
  }
  return null;
}

/** Whether a host has used up its monthly cap (a cap of 0 or less means no cap). */
export function hostCapReached(hostedThisMonth: number, cap: number): boolean {
  return cap > 0 && hostedThisMonth >= cap;
}

/** Whether `host` already linked `target` within DIVERSITY_WINDOW_DAYS. */
export function repeatsHost(edges: readonly LinkEdge[], host: string, target: string, now: Date = new Date()): boolean {
  return edges.some((edge) => edge.host === host && edge.target === target && within(edge, DIVERSITY_WINDOW_DAYS, now));
}

/** Every graph rule a link host -> target breaks, in a fixed order. */
export function graphBlocks(
  input: { edges: readonly LinkEdge[]; host: string; target: string; hostedThisMonth: number; cap: number; partnerLinksInArticle?: number },
  now: Date = new Date(),
): BlockReason[] {
  const blocks: BlockReason[] = [];
  if (isSwap(input.edges, input.host, input.target)) blocks.push("swap");
  else if (loopPath(input.edges, input.host, input.target, now)) blocks.push("loop");
  if (hostCapReached(input.hostedThisMonth, input.cap)) blocks.push("cap");
  if (repeatsHost(input.edges, input.host, input.target, now)) blocks.push("repeat_host");
  if (input.partnerLinksInArticle !== undefined && input.partnerLinksInArticle >= MAX_PARTNER_LINKS_PER_ARTICLE) blocks.push("article_full");
  return blocks;
}
