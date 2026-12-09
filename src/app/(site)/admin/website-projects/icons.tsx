/**
 * The mockups' own line icons (repget-website-creation-v7.html "paths"), drawn the same way:
 * 24px box, 1.7 stroke, no fill. Constant markup only.
 */
const PATHS = {
  grid: "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>",
  inbox: "<path d=\"M3 4h18l-1 16H4L3 4zM3 13h5l2 3h4l2-3h5\"/>",
  users: "<circle cx=\"9\" cy=\"7\" r=\"3\"/><path d=\"M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5v2\"/>",
  coins: "<ellipse cx=\"10\" cy=\"6\" rx=\"6\" ry=\"3\"/><path d=\"M4 6v5c0 2 3 3 6 3m6-8v4M4 11v5c0 2 3 3 6 3\"/><ellipse cx=\"16\" cy=\"14\" rx=\"5\" ry=\"3\"/><path d=\"M11 14v4c0 2 2 3 5 3s5-1 5-3v-4\"/>",
  settings: "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2\"/>",
  messages: "<path d=\"M20 13a3 3 0 0 1-3 3H9l-5 4V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3zM8 9h8M8 12h5\"/>",
  moon: "<path d=\"M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10z\"/>",
  sun: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2\"/>",
  bell: "<path d=\"M5 17h14l-2-3V8a5 5 0 0 0-10 0v6zM10 20h4\"/>",
  search: "<circle cx=\"10.8\" cy=\"10.8\" r=\"6.8\"/><path d=\"m16 16 4 4\"/>",
  menu: "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
  panel: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M15 4v16\"/>",
  plus: "<path d=\"M12 5v14M5 12h14\"/>",
  paperclip: "<path d=\"m8 14 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l10-10m-3 13 6-6\"/>",
  chart: "<path d=\"M3 3v18h18M6 16l5-5 4 3 5-7m-5 0h5v5\"/>",
  checkcircle: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/>",
  note: "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h4\"/>",
  send: "<path d=\"m22 2-7 20-4-9-9-4 20-7zM11 13 22 2\"/>",
  chevron: "<path d=\"m9 18 6-6-6-6\"/>",
  close: "<path d=\"m6 6 12 12M6 18 18 6\"/>",
  check: "<path d=\"m5 12 4 4L19 6\"/>",
  monitor: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M12 17v4m-5 0h10\"/>",
  flag: "<path d=\"M5 22V3h14l-3 4 3 4H5\"/>",
  rocket: "<path d=\"M12 15 8 19l-1-4-4-1 4-4c3-5 8-8 14-7-1 6-4 11-9 14zM8 11l5 5M3 21l3-3\"/><circle cx=\"16\" cy=\"8\" r=\"2\"/>",
  file: "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h6\"/>",
  download: "<path d=\"M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4\"/>",
  layout: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M9 9v11\"/>",
  up: "<path d=\"M7 17 17 7M7 7h10v10\"/>",
  arrow: "<path d=\"M5 12h14m-6-6 6 6-6 6\"/>",
  edit: "<path d=\"M15 5l4 4m-3-6 5 5-11 11-6 1 1-6z\"/>",
  lock: "<rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3M12 14v3\"/>",
  spark: "<path d=\"M12 2c1 6 3 8 9 10-6 1-8 3-9 10-1-6-3-8-9-10 6-2 8-4 9-10zM20 2v5m-2.5-2.5h5\"/>",
  globe: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18\"/>",
} as const;

export type IconName = keyof typeof PATHS;

export function Ico({ name, className }: { name: IconName; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />;
}
