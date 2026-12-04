/**
 * The Network design's icon set (repget-network-rewards-edition.html ICONS),
 * the ones its pages use: 24x24 strokes drawn by .rgn .icon (network.css).
 * Static markup from the design, never user input.
 */

const ICONS = {
  "home": "<path d=\"m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z\"/>",
  "compass": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m15.5 8.5-2 5-5 2 2-5 5-2Z\"/>",
  "network": "<rect x=\"9\" y=\"2\" width=\"6\" height=\"6\" rx=\"2\"/><rect x=\"2\" y=\"16\" width=\"6\" height=\"6\" rx=\"2\"/><rect x=\"16\" y=\"16\" width=\"6\" height=\"6\" rx=\"2\"/><path d=\"M12 8v4M5 16v-4h14v4\"/>",
  "search": "<circle cx=\"10.8\" cy=\"10.8\" r=\"6.8\"/><path d=\"m16 16 4 4\"/>",
  "user": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>",
  "users": "<circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M2 21v-3a7 7 0 0 1 14 0v3M16 5a3 3 0 1 1 0 6m2 3a5 5 0 0 1 4 5v2\"/>",
  "message": "<path d=\"M21 11.5a8.5 8.5 0 0 1-8.5 8.5H5l-3 2 1.5-5A8.5 8.5 0 1 1 21 11.5Z\"/>",
  "messages": "<path d=\"M19 11a7 7 0 0 1-7 7H6l-3 2 1.5-4A7 7 0 1 1 19 11Z\"/><path d=\"M21 5a8 8 0 0 1 0 13l1 3-4-1\"/>",
  "edit": "<path d=\"m14 5 5 5M4 20l5-1L21 7l-4-4L5 15Z\"/>",
  "up": "<path d=\"m5 14 7-8 7 8H5Z\"/>",
  "eye": "<path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "arrow": "<path d=\"M5 12h14m-6-6 6 6-6 6\"/>",
  "arrowleft": "<path d=\"M19 12H5m6-6-6 6 6 6\"/>",
  "plus": "<path d=\"M12 5v14M5 12h14\"/>",
  "check": "<path d=\"m5 12 4 4L19 6\"/>",
  "external": "<path d=\"M13 5h6v6m0-6-9 9M9 5H5v14h14v-4\"/>",
  "share": "<path d=\"M12 16V3m-5 5 5-5 5 5M5 12v8h14v-8\"/>",
  "more": "<circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/>",
  "flag": "<path d=\"M4 22V3h8l2 3h6v11h-7l-2-3H4\"/>",
  "link": "<path d=\"m10 13 4-4m-6 6-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m4 2 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0\" transform=\"translate(1 0) scale(.93)\"/>",
  "pin": "<path d=\"M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>",
  "calendar": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 2v6m10-6v6M3 10h18\"/>",
  "globe": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><ellipse cx=\"12\" cy=\"12\" rx=\"4\" ry=\"9\"/><path d=\"M3 12h18\"/>",
  "lock": "<rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V6a4 4 0 0 1 8 0v4\"/>",
  "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 6 9 7 9-7\"/>",
  "send": "<path d=\"m22 2-8 20-4-8-8-4 20-8ZM10 14 22 2\"/>",
  "close": "<path d=\"m6 6 12 12M18 6 6 18\"/>",
  "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
  "chevron": "<path d=\"m6 9 6 6 6-6\"/>",
  "help": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9 9a3 3 0 1 1 4 2.8c-1 .5-1 1.2-1 2.2m0 3h.01\"/>",
  "trending": "<path d=\"m3 17 6-6 4 4 7-8M14 7h6v6\"/>",
  "bookmark": "<path d=\"M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z\"/>",
  "shield": "<path d=\"M12 22c5-3 8-7 8-13V5l-8-3-8 3v4c0 6 3 10 8 13Z\"/><path d=\"m9 12 2 2 4-4\"/>",
  "badge": "<path d=\"m12 2 3 2 3 .3 1 3 2 2-1 3 .3 3-3 1-2 3-3-1-3 1-2-3-3-1 .3-3-1-3 2-2 1-3 3-.3Z\"/><path d=\"m9 11 2 2 4-4\"/>",
  "hide": "<path d=\"m3 3 18 18M10 10a3 3 0 0 0 4 4M6.5 6.5A13 13 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-1M10 5a10 10 0 0 1 2 0c6 0 10 7 10 7a14 14 0 0 1-3 3\"/>",
  "copy": "<rect x=\"8\" y=\"8\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"M16 8V4H4v12h4\"/>",
  "bell": "<path d=\"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4\"/>",
  "checkcircle": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/>",
  "award": "<circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"m8 14-2 8 6-4 6 4-2-8\"/>",
  "wallet": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"15\" rx=\"2\"/><path d=\"M3 8V5l14-3v3M21 10h-6a3 3 0 0 0 0 6h6M16 13h.01\"/>",
  "rocket": "<path d=\"M12 15 9 12c2-7 6-9 12-9 0 6-2 10-9 12ZM9 12H5l-3 4 5 1M12 15v4l-4 3-1-5M15 8h.01M4 20l-1 1\"/><circle cx=\"16\" cy=\"8\" r=\"2\"/>",
  "target": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>",
  "chart": "<path d=\"M3 3v18h18M7 16v-4M12 16V7M17 16v-7\"/>"
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}
