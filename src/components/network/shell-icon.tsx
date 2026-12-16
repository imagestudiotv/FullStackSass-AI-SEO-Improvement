import { EngageIcon, type EngageIconName } from "./engage-icon";

/**
 * The design's icons the shell adds (repget-network-rewards-edition.html
 * ICONS: megaphone, moon, sun, download) on top of the Network's and the
 * engagement wave's sets, and the share channels' symbols (design
 * shareIcon). Static markup from the design, never user input.
 */

const EXTRA = {
  megaphone: '<path d="m3 10 5 0 11-5v14l-11-5H3v-4Zm5 4 2 6h3l-2-5M21 10v4"/>',
  moon: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
  // The redesign's (16 Dec 2026): the panels' diagonal arrow, the post window's picture, video and text.
  arrowup: '<path d="M7 17 17 7M7 7h10v10"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3"/>',
  text: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 8h10M7 12h10M7 16h6"/>',
  passport: '<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="10" r="3.5"/><path d="M9 17h6"/>',
} as const;

export type ShellIconName = EngageIconName | keyof typeof EXTRA;

export function ShellIcon({ name, className = "" }: { name: ShellIconName; className?: string }) {
  if (name in EXTRA) {
    return <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: EXTRA[name as keyof typeof EXTRA] }} />;
  }
  return <EngageIcon name={name} className={className} />;
}

const SHARE = {
  linkedin:
    '<rect x="1" y="1" width="22" height="22" rx="11" fill="#0a66c2" stroke="none"/><path d="M6.5 9.5h2.7V18H6.5zM11 9.5h2.6v1.2c.7-1 1.5-1.4 2.8-1.4 2.6 0 3.3 1.5 3.3 4V18H17v-4.1c0-1.3-.3-2.2-1.6-2.2s-1.8 1-1.8 2.2V18H11z" fill="white" stroke="none"/><circle cx="7.85" cy="6.7" r="1.5" fill="white" stroke="none"/>',
  facebook:
    '<circle cx="12" cy="12" r="11" fill="#1877f2" stroke="none"/><path d="M13.5 21.8V13h3l.5-3h-3.5V8c0-1 .5-1.5 1.6-1.5H17V3.8c-.8-.1-1.5-.3-2.6-.3-2.7 0-4.5 1.6-4.5 4.6V10H7v3h2.9v8.8" fill="white" stroke="none"/>',
  x: '<circle cx="12" cy="12" r="11" fill="#15171c" stroke="none"/><path d="M6 5.7h3.5l8.8 12.6h-3.5L6 5.7Zm.2 12.6 5.1-6m1.9-2 4.3-4.6" stroke="white" stroke-width="1.35"/>',
  whatsapp:
    '<circle cx="12" cy="12" r="11" fill="#20bf63" stroke="none"/><path d="M5.5 18.3l.9-3A6.4 6.4 0 1 1 9 18l-3.5.3Z" stroke="white" stroke-width="1.35"/><path d="M9 8.3c-.9.4-1.3 1.6-.2 3.4 1 1.8 3 3.2 4.6 3.1 1 0 1.9-.9 1.6-1.4-.5-.5-1.5-1-2-1-.3.1-.5.8-.9.8-.8-.2-2-1.3-2.2-2 .1-.4.7-.7.6-1.1-.2-.6-.9-1.9-1.5-1.8Z" fill="white" stroke="none"/>',
  gmail:
    '<rect x="1" y="3" width="22" height="18" rx="4" fill="white" stroke="none"/><path d="M3 19V6l9 7 9-7v13" stroke="#ea4335" stroke-width="3"/><path d="M3 8v11" stroke="#4285f4" stroke-width="3"/><path d="M21 8v11" stroke="#34a853" stroke-width="3"/>',
} as const;

export function ShareSymbol({ name }: { name: keyof typeof SHARE }) {
  return (
    <svg
      className={`share-symbol share-symbol-${name}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: SHARE[name] }}
    />
  );
}
