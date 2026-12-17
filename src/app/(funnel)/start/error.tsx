"use client";

import { SiteErrorPanel } from "@/components/site-error-panel";

/** Error boundary of the start funnel, inside its frame, in the address's language. As app/(marketing)/error.tsx. */
export default function StartError({ error, retry }: { error: unknown; retry: () => void }) {
  return <SiteErrorPanel error={error} retry={retry} />;
}
