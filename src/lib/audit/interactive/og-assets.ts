/**
 * Files the share picture (api/audit/report/[id]/og) reads at run time,
 * relative to the project root. That route is dynamic, so the build's file
 * tracer cannot see these reads: next.config.ts lists the same paths under
 * outputFileTracingIncludes for the route, and og-assets.test.ts keeps the
 * two lists in step.
 */
export const OG_ROUTE = "/api/audit/report/[id]/og";
export const OG_FONT = "brand/fonts/Inter-ExtraBold-ascii.ttf";
export const OG_LOGO = "public/images/repget-logo-light.png";
export const OG_ASSETS = [OG_FONT, OG_LOGO] as const;
