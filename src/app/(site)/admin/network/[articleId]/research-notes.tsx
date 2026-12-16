import { readAssessment } from "@/lib/articles/guard-types";
import { linksTo } from "@/lib/articles/link-guard";
import { readResearch } from "@/lib/articles/research-types";
import { formatNumber } from "@/lib/i18n/format";

/**
 * Why the research came out as it did, which sellers were kept out of it, and
 * the customer's own offers the writer was given: the facts behind the
 * automatic checks, for the RepGet team. From articles.research (diagnostics,
 * excludedSellers) and articles.assessment (basis.offers); nothing for an
 * article written without the safer rules. Never for a customer's page.
 */

/** researchTally's one reason (lib/articles/research-diagnostics.ts), in words. */
const OUTCOMES: Record<string, string> = {
  enough_sources: "Enough sources were read.",
  no_provider: "No search service was available.",
  no_market: "The website's country or language is missing, so nothing could be searched.",
  not_searched: "No search was made.",
  search_failed: "The searches failed.",
  zero_results: "The searches found nothing.",
  only_sellers: "The pages found were other sellers' pages.",
  no_eligible_pages: "No result was a page that can be used as a source.",
  nothing_relevant: "None of the pages found was about this topic.",
  too_few_sources: "Too few pages could be read.",
  access_gate: "Pages did not let RepGet read them.",
  http_3xx: "Pages sent RepGet to another address.",
  http_4xx: "Pages were gone or refused RepGet.",
  http_5xx: "Pages answered with an error.",
  timeout: "Pages took too long to answer.",
  unresolved_redirect: "Search results did not lead to a page.",
  thin_text: "Pages had too little text.",
  not_html: "Results were files, not pages.",
  too_large: "Pages were too large to read.",
  unsafe_address: "Addresses were not safe to open.",
  fetch_failed: "Pages could not be opened.",
};

const SELLERS_SHOWN = 8;
const OFFERS_SHOWN = 6;
const n = (value: number) => formatNumber(value, "en");

export function ResearchNotes({ article }: { article: { research: unknown; assessment: unknown; bodyHtml: string | null } }) {
  const research = readResearch(article.research);
  const assessment = readAssessment(article.assessment);
  const diagnostics = research?.diagnostics;
  const sellers = [...new Set((research?.excludedSellers ?? assessment?.basis.excludedSellers ?? []).map((seller) => seller.name ?? seller.host))];
  const offers = assessment?.basis.offers ?? [];
  if (!diagnostics && sellers.length === 0 && !assessment) return null;

  return (
    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
      {diagnostics ? (
        <div className="min-w-0">
          <dt className="text-muted-foreground">How the research went</dt>
          <dd className="mt-0.5">
            {OUTCOMES[diagnostics.outcome] ?? "The reason was not recorded."}
            <span className="block text-xs text-muted-foreground">
              {`Searches: ${n(diagnostics.searches)}. Usable results: ${n(diagnostics.candidates)}. Pages read: ${n(diagnostics.read)}.`}
            </span>
          </dd>
        </div>
      ) : null}
      {sellers.length > 0 ? (
        <div className="min-w-0">
          <dt className="text-muted-foreground">Other sellers kept out</dt>
          <dd className="mt-0.5 wrap-anywhere">
            {sellers.slice(0, SELLERS_SHOWN).join(", ")}
            {sellers.length > SELLERS_SHOWN ? ` and ${n(sellers.length - SELLERS_SHOWN)} more` : ""}
            <span className="block text-xs text-muted-foreground">Their pages are not used as sources.</span>
          </dd>
        </div>
      ) : null}
      {assessment ? (
        <div className="min-w-0 sm:col-span-2">
          <dt className="text-muted-foreground">The customer&apos;s own offers given to the writer</dt>
          <dd className="mt-0.5">
            {offers.length === 0 ? (
              "None."
            ) : (
              <ul className="space-y-1">
                {offers.slice(0, OFFERS_SHOWN).map((offer) => {
                  const page = offer.url && /^https?:\/\//i.test(offer.url) ? offer.url : null;
                  return (
                    <li key={offer.id} className="wrap-anywhere">
                      {offer.name}
                      {offer.price ? `, ${offer.price}` : ", no price"}
                      <span className="text-xs text-muted-foreground">
                        {page ? (linksTo(article.bodyHtml ?? "", page) ? " (linked in the text) " : " (not linked in the text) ") : " (the customer's own words)"}
                        {page ? (
                          <a href={page} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                            Open its page
                          </a>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
                {offers.length > OFFERS_SHOWN ? <li className="text-xs text-muted-foreground">{`and ${n(offers.length - OFFERS_SHOWN)} more`}</li> : null}
              </ul>
            )}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
