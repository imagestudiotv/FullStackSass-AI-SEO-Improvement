/**
 * The Dec 8 mockups' line icons (repget-website-creation-v7.html and -improvements-v3.html "paths"):
 * 24px box, stroke 1.7, no fill (the .ico rule). Constant markup only.
 */
const PATHS = {
  calendar: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M16 3v4M8 3v4M3 10h18\"/>",
  refresh: "<path d=\"M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5m-4 4a8 8 0 0 0 14 5l3-3m0 5v-5h-5\"/>",
  arrow: "<path d=\"M5 12h14m-6-6 6 6-6 6\"/>",
  back: "<path d=\"M19 12H5m6-6-6 6 6 6\"/>",
  up: "<path d=\"M7 17 17 7M7 7h10v10\"/>",
  down: "<path d=\"m6 9 6 6 6-6\"/>",
  chevron: "<path d=\"m9 18 6-6-6-6\"/>",
  check: "<path d=\"m5 12 4 4L19 6\"/>",
  globe: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18\"/>",
  spark: "<path d=\"M12 2c1 6 3 8 9 10-6 1-8 3-9 10-1-6-3-8-9-10 6-2 8-4 9-10zM20 2v5m-2.5-2.5h5\"/>",
  layout: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M9 9v11\"/>",
  pen: "<path d=\"m13 6 5 5m-2-8 5 5-12 12-6 1 1-6L16 3z\"/>",
  chart: "<path d=\"M3 3v18h18M6 16l5-5 4 3 5-7m-5 0h5v5\"/>",
  code: "<path d=\"m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16\"/>",
  rocket: "<path d=\"M12 15 8 19l-1-4-4-1 4-4c3-5 8-8 14-7-1 6-4 11-9 14zM8 11l5 5M3 21l3-3\"/><circle cx=\"16\" cy=\"8\" r=\"2\"/>",
  phone: "<rect x=\"7\" y=\"2\" width=\"10\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>",
  search: "<circle cx=\"10.8\" cy=\"10.8\" r=\"6.8\"/><path d=\"m16 16 4 4\"/>",
  messages: "<path d=\"M20 13a3 3 0 0 1-3 3H9l-5 4V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3zM8 9h8M8 12h5\"/>",
  lock: "<rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3M12 14v3\"/>",
  moon: "<path d=\"M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10z\"/>",
  sun: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2\"/>",
  menu: "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
  building: "<rect x=\"5\" y=\"3\" width=\"14\" height=\"18\" rx=\"1\"/><path d=\"M9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1M10 21v-3h4v3\"/>",
  bag: "<path d=\"M5 8h14l2 13H3L5 8zM9 8V6a3 3 0 0 1 6 0v2\"/>",
  user: "<circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>",
  image: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8\" cy=\"8\" r=\"2\"/><path d=\"m3 17 5-5 4 4 4-6 5 6\"/>",
  grid: "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>",
  file: "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h6\"/>",
  link: "<path d=\"M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2\"/>",
  share: "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"m9 11 6-4m-6 7 6 4\"/>",
  coins: "<ellipse cx=\"10\" cy=\"6\" rx=\"6\" ry=\"3\"/><path d=\"M4 6v5c0 2 3 3 6 3m6-8v4M4 11v5c0 2 3 3 6 3\"/><ellipse cx=\"16\" cy=\"14\" rx=\"5\" ry=\"3\"/><path d=\"M11 14v4c0 2 2 3 5 3s5-1 5-3v-4\"/>",
  settings: "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2\"/>",
  bell: "<path d=\"M5 17h14l-2-3V8a5 5 0 0 0-10 0v6zM10 20h4\"/>",
  paperclip: "<path d=\"m8 14 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l10-10m-3 13 6-6\"/>",
  send: "<path d=\"m22 2-7 20-4-9-9-4 20-7zM11 13 22 2\"/>",
  clock: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l4 2\"/>",
  folder: "<path d=\"M3 6h7l2 2h9v12H3z\"/>",
  note: "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h4\"/>",
  close: "<path d=\"m6 6 12 12M6 18 18 6\"/>",
  plus: "<path d=\"M12 5v14M5 12h14\"/>",
  panel: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M15 4v16\"/>",
  download: "<path d=\"M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4\"/>",
  external: "<path d=\"M13 3h8v8m0-8-10 10M10 3H3v18h18v-7\"/>",
  inbox: "<path d=\"M3 4h18l-1 16H4L3 4zM3 13h5l2 3h4l2-3h5\"/>",
  flag: "<path d=\"M5 22V3h14l-3 4 3 4H5\"/>",
  users: "<circle cx=\"9\" cy=\"7\" r=\"3\"/><path d=\"M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5v2\"/>",
  checkcircle: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/>",
  monitor: "<rect x=\"3\" y=\"3\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M12 17v4m-5 0h10\"/>",
  home: "<path d=\"m3 10 9-7 9 7v11h-7v-7h-4v7H3z\"/>",
  edit: "<path d=\"M15 5l4 4m-3-6 5 5-11 11-6 1 1-6z\"/>",
  wrench: "<path d=\"M14.5 4.5a4.5 4.5 0 0 0 5.5 5.5l-9.5 9.5a2 2 0 1 1-2.8-2.8L17.2 7.2a4.5 4.5 0 0 1-2.7-2.7z\"/>",
  bug: "<path d=\"M9 7.5V5.8a3 3 0 0 1 6 0v1.7\"/><rect x=\"7\" y=\"7.5\" width=\"10\" height=\"9\" rx=\"4.5\"/><path d=\"M4 9.5h3m10 0h3M4 14h3m10 0h3M8 3.5l2 2m6-2-2 2M9 20l1.5-2M15 20l-1.5-2\"/>",
  gauge: "<path d=\"M5 16a7 7 0 1 1 14 0\"/><path d=\"M12 13l4-4\"/><path d=\"M4 16h16\"/><circle cx=\"12\" cy=\"16\" r=\"1.5\"/>",
  cursor: "<path d=\"M5 4l11 8-5 1 2 6-2.5 1-2.1-6L5 18z\"/>",
  shield: "<path d=\"M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z\"/><path d=\"m9 12 2 2 4-4\" transform=\"translate(-2 -1)\"/>",
  puzzle: "<path d=\"M9 4h4a2 2 0 0 1 2 2v1h1a2.5 2.5 0 1 1 0 5h-1v1a2 2 0 0 1-2 2H9v-1a2.5 2.5 0 1 0-5 0v1H6a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-1\"/><path d=\"M9 4v1a2.5 2.5 0 1 1-5 0V4\"/>",
  bolt: "<path d=\"M13 2 4 13h6l-1 9 9-11h-6l1-9z\"/>",
} as const;

export type IconName = keyof typeof PATHS;

export function isIconName(value: string): value is IconName {
  return value in PATHS;
}

/** One icon; the className carries the page's .ico rule. */
export function Ico({ name, className }: { name: IconName; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />;
}
