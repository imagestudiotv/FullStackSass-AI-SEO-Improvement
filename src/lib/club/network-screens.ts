/**
 * The redesign's new Network screens (16 Dec 2026 ticket) and which of them
 * are finished. A screen is linked - in the Network menu, the side boxes and
 * from other pages - and may be indexed only once it says true here; before
 * that its address works but nothing points at it. Pure and browser-safe.
 *
 * One line per screen, so two people finishing two screens never edit the
 * same line.
 */
export const NETWORK_SCREENS = {
  meet: false,
  opportunities: false,
  search: false,
  rankings: false,
  discovery: false,
} as const satisfies Record<string, boolean>;

export type NetworkScreen = keyof typeof NETWORK_SCREENS;

/** Whether a screen is finished, so it may be linked. (A function: the constants above are literals, and a comparison with one would be flagged.) */
export function screenReady(screen: NetworkScreen): boolean {
  return (NETWORK_SCREENS as Record<NetworkScreen, boolean>)[screen];
}

/** Every screen's public address, without a language prefix. */
export const SCREEN_PATHS: ReadonlySet<string> = new Set((Object.keys(NETWORK_SCREENS) as NetworkScreen[]).map((screen) => `/network/${screen}`));
