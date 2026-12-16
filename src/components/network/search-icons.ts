import type { SearchScope } from "@/lib/club/network-search-rules";

import type { ShellIconName } from "./shell-icon";

/** Search Network's icon per tab (design networkScopes). Apart from the panel: the server's results use it too. */
export const SCOPE_ICONS: Record<SearchScope, ShellIconName> = { all: "search", businesses: "compass", posts: "text", opportunities: "handshake", growth: "chart", polls: "chart", services: "globe" };
