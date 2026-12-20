/** The dashboard's tabs in the design's order; `?tab=` opens one. Also read on the server, so it stands apart from the client files. */
export const TABS = ["overview", "tables", "external", "visibility", "delivery", "publications", "channels", "mentions", "amplification", "contributors", "backlinks"] as const;
export type Tab = (typeof TABS)[number];
