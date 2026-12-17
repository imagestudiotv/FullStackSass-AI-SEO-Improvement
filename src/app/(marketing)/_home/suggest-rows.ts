import type { BrandMatch } from "@/lib/websites/brand-search";
import type { SiteCard } from "@/lib/websites/site-card";

/** Rows under a website field, at most: the homepage's (hero-form.tsx) and the start funnel's (app/(funnel)/start/website-field.tsx). */
const MAX_ROWS = 5;

/** One row under the field: the typed site read by our server, or a company Brandfetch found. */
export type SuggestRow = {
  /** What choosing it starts the plan for. */
  target: string;
  domain: string;
  name: string;
  description: string | null;
  icon: Pick<SiteCard, "name" | "faviconUrl" | "faviconTone">;
  brand: boolean;
};

/** The typed site first, when it was read; then the companies of its name, each domain once. */
export function suggestRows(typed: { target: string; card: SiteCard } | null, brands: BrandMatch[]): SuggestRow[] {
  const rows: SuggestRow[] = [];
  if (typed) {
    const { card } = typed;
    rows.push({ target: typed.target, domain: card.domain, name: card.name, description: card.description, icon: card, brand: false });
  }
  for (const brand of brands) {
    if (rows.length >= MAX_ROWS) break;
    if (rows.some((row) => row.domain.replace(/^www\./, "") === brand.domain.replace(/^www\./, ""))) continue;
    rows.push({
      target: brand.domain,
      domain: brand.domain,
      name: brand.name,
      description: null,
      icon: { name: brand.name, faviconUrl: brand.icon, faviconTone: null },
      brand: true,
    });
  }
  return rows;
}
