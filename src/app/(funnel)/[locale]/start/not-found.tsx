import type { Metadata } from "next";

import { NotFoundPanel } from "@/components/not-found-panel";
import { notFoundCopy } from "@/lib/i18n/site-chrome";

/** /xx/start and /en/start: the public site's "page not found", as app/(localized)/[locale]/not-found.tsx. */
export const metadata: Metadata = { title: "Page not found" };

export default function StartNotFound() {
  return <NotFoundPanel copy={notFoundCopy()} />;
}
