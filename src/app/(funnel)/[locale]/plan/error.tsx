"use client";

import { SiteErrorPanel } from "@/components/site-error-panel";

/** Error boundary of the 30-day plan funnel, as the start funnel's (../start/error.tsx). */
export default function PlanError({ error, retry }: { error: unknown; retry: () => void }) {
  return <SiteErrorPanel error={error} retry={retry} />;
}
