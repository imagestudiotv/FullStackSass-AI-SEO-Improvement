import type { ReactNode } from "react";

/**
 * The step-34 design's full-colour platform marks (its `stripIcon()`), for
 * the 3D drawings: unlike components/brand-icons.tsx (one colour, picked by
 * CSS), these carry the brands' own colours, as drawn. Decorative only:
 * aria-hidden, and never the only label of anything.
 */
export type StripIconName = "ChatGPT" | "Instagram" | "LinkedIn" | "YouTube" | "X";

const svg = (body: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {body}
  </svg>
);

const ICONS: Record<StripIconName, ReactNode> = {
  ChatGPT: svg(
    <g stroke="#278b72" strokeWidth="1.3" strokeLinecap="round">
      {Array.from({ length: 18 }, (_, i) => (
        <path key={i} d="M12 3.2 10.8 10.5" transform={`rotate(${i * 20} 12 12)`} />
      ))}
    </g>,
  ),
  Instagram: svg(
    <g fill="none" stroke="#d93a91" strokeWidth="2.3">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.4" cy="6.9" r=".8" fill="#d93a91" stroke="none" />
    </g>,
  ),
  LinkedIn: svg(
    <>
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#0a66c2" />
      <path
        fill="#fff"
        d="M5.5 9.3H8.5V19H5.5ZM7 5a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 7 5ZM10.4 9.3h2.9v1.3c.7-1 1.6-1.6 3.1-1.6 2.8 0 3.6 1.8 3.6 4.2V19h-3v-5.2c0-1.2-.2-2.2-1.6-2.2s-2 1-2 2.1V19h-3z"
      />
    </>,
  ),
  YouTube: svg(
    <>
      <rect x="1" y="4.7" width="22" height="14.6" rx="4.3" fill="#ff0038" />
      <path d="M10 8l6 4-6 4Z" fill="#fff" />
    </>,
  ),
  X: svg(
    <path
      fill="currentColor"
      d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933Zm-1.29 19.492h2.039L6.488 3.24H4.3Z"
    />,
  ),
};

export function StripIcon({ name }: { name: StripIconName }) {
  return <>{ICONS[name]}</>;
}
