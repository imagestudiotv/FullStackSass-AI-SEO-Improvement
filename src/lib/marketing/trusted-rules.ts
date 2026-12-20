/** The homepage's trusted logos: the limits the page, the admin screen and the server share. Pure, browser-safe. */

/** A business as the homepage shows it. */
export type TrustedLogo = { id: string; handle: string; name: string; logoUrl: string };

/** Fewer logos than this look like an empty shelf: the homepage then shows the number and the link only. */
export const TRUSTED_LOGOS_MIN = 4;

/** At most this many are picked. */
export const TRUSTED_LOGOS_MAX = 24;

/** From this many the row is wider than the page and glides (desktop); fewer stand still, centred. */
export const TRUSTED_LOGOS_MOVE = 8;
