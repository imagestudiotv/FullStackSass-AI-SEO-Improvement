"use client";

import { SiteErrorPanel } from "@/components/site-error-panel";

/**
 * Error boundary of the translated public pages (/es, /fr, /it, /de, /ro -
 * their Network included), inside the site's frame, in the address's
 * language. As app/(marketing)/error.tsx.
 */
export default function LocalizedError({ error, retry }: { error: unknown; retry: () => void }) {
  return <SiteErrorPanel error={error} retry={retry} />;
}
