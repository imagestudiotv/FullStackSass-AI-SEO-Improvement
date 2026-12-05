import { Icon, type IconName } from "./icon";

/**
 * The design's icons the engagement pages add (repget-network-rewards-edition.html
 * ICONS and composerIcon): award, trophy, flame, gift... Static markup from
 * the design, never user input. Any base icon name works too.
 */

const EXTRA = {
  award: "<circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"m8 14-2 8 6-4 6 4-2-8\"/>",
  sparkle: "<path d=\"M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5L12 2ZM20 2v4M18 4h4\"/>",
  bolt: "<path d=\"m13 2-9 12h7l-1 8 10-12h-7l1-8Z\"/>",
  trophy: "<path d=\"M8 21h8m-4-4v4M7 4h10v7a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4\"/>",
  crown: "<path d=\"m2 8 5 4 5-7 5 7 5-4-3 10H5L2 8Zm3 13h14\"/>",
  flame: "<path d=\"M12 22c-4.4 0-7-3-7-7 0-3.3 2-6 4-8 .2 2.4 1.4 3.5 2 4 2-3 2.5-6 2-9 4.2 4.3 6 8.3 6 13 0 4-2.8 7-7 7Z\"/>",
  gem: "<path d=\"M3 9 7 4h10l4 5-9 12L3 9Zm0 0h18M7 4l5 17 5-17\"/>",
  gift: "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"/><path d=\"M5 12v9h14v-9M12 8v13M12 8H7a3 3 0 1 1 3-3Zm0 0h5a3 3 0 1 0-3-3Z\"/>",
  wallet: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"15\" rx=\"2\"/><path d=\"M3 8V5l14-3v3M21 10h-6a3 3 0 0 0 0 6h6M16 13h.01\"/>",
  rocket: "<path d=\"M12 15 9 12c2-7 6-9 12-9 0 6-2 10-9 12ZM9 12H5l-3 4 5 1M12 15v4l-4 3-1-5M15 8h.01M4 20l-1 1\"/><circle cx=\"16\" cy=\"8\" r=\"2\"/>",
  target: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>",
  heart: "<path d=\"M20.8 5.7a5.4 5.4 0 0 0-7.6 0L12 7l-1.2-1.3a5.4 5.4 0 0 0-7.6 7.6L12 22l8.8-8.7a5.4 5.4 0 0 0 0-7.6Z\"/>",
  handshake: "<path d=\"m2 11 5-6 5 2 4-2 6 6-7 8-3-1-3 1-7-8Zm10-4-3 4 3 2 3-3 4 4\"/>",
  file: "<path d=\"M5 3h10l4 4v14H5Z M15 3v5h4M8 12h8m-8 4h6\"/>",
  chart: "<path d=\"M3 3v18h18M7 16v-4M12 16V7M17 16v-7\"/>",
  clock: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
  circle: "<circle cx=\"12\" cy=\"12\" r=\"9\"/>",
  poll: "<path d=\"M3 20h18M6 16v-5m6 5V4m6 12V8\"/>",
  refresh: "<path d=\"M20 9a8 8 0 1 0 0 6M20 3v6h-6\"/>",
} as const;

export type EngageIconName = IconName | keyof typeof EXTRA;

export function EngageIcon({ name, className = "" }: { name: EngageIconName | string; className?: string }) {
  if (name in EXTRA) {
    return <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: EXTRA[name as keyof typeof EXTRA] }} />;
  }
  return <Icon name={name as IconName} className={className} />;
}
