import "server-only";

import { cache } from "react";

import { isDatabaseConfigured } from "@/lib/db";

import { impactEnabled } from "./switch";

/**
 * Whether the menus lead to RepGet Impact: only while its pages are open to
 * everybody. The prebuilt pages carry the answer of their last build, so
 * Admin -> Impact rebuilds them when the switch changes (lib/impact/admin.ts).
 */
export const impactInMenus = cache(async (): Promise<boolean> => isDatabaseConfigured() && (await impactEnabled()));
