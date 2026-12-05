import { Icon, type IconName } from "../icon";

/**
 * The design's icons the paid pages add to ../icon.tsx's set (same 24x24
 * strokes, drawn by .rgn .icon). Static markup from the design, never user
 * input. PayIcon takes either set's names.
 */

const PAY_ICONS = {
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  rocket: '<path d="M12 15 9 12c2-7 6-9 12-9 0 6-2 10-9 12ZM9 12H5l-3 4 5 1M12 15v4l-4 3-1-5M15 8h.01M4 20l-1 1"/><circle cx="16" cy="8" r="2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  megaphone: '<path d="m3 10 5 0 11-5v14l-11-5H3v-4Zm5 4 2 6h3l-2-5M21 10v4"/>',
  sparkle: '<path d="M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5L12 2ZM20 2v4M18 4h4"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8V5l14-3v3M21 10h-6a3 3 0 0 0 0 6h6M16 13h.01"/>',
  chart: '<path d="M3 3v18h18M7 16v-4M12 16V7M17 16v-7"/>',
  credit: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8H7a3 3 0 1 1 3-3Zm0 0h5a3 3 0 1 0-3-3Z"/>',
  crown: '<path d="m2 8 5 4 5-7 5 7 5-4-3 10H5L2 8Zm3 13h14"/>',
  refresh: '<path d="M20 9a8 8 0 1 0 0 6M20 3v6h-6"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
} as const;

export type PayIconName = keyof typeof PAY_ICONS | IconName;

export function PayIcon({ name, className = "" }: { name: PayIconName; className?: string }) {
  if (name in PAY_ICONS) {
    return <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PAY_ICONS[name as keyof typeof PAY_ICONS] }} />;
  }
  return <Icon name={name as IconName} className={className} />;
}
