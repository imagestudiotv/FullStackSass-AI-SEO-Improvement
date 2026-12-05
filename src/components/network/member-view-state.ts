import "server-only";

import { cache } from "react";

/**
 * Per request: whether this render is the member view of a public Network
 * page inside the dashboard (lib/club/member-view.ts). The internal route
 * (app/(site)/(app)/network-in-app) turns it on before its page renders;
 * NetworkShell reads it to draw the dashboard variant. Outside that route
 * (and outside a request, in tests) it stays off.
 */
export const memberView = cache((): { inApp: boolean } => ({ inApp: false }));
