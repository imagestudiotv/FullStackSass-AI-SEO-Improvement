import { TLDR_LABELS } from "@/lib/blog/tldr";
import type { Locale } from "@/lib/i18n/config";

/**
 * A post's TL;DR, right after the tool banner (Daniel, 2026-12-02: "Right
 * after this section to add also TL;DR section"). Nothing at all for a post
 * without one (posts written before it), never an empty box. Plain text the
 * points are, escaped by React. Drawn like the short answer's card, with the
 * banner's orange as its accent.
 */
export function BlogTldr({ points, locale }: { points: string[] | undefined; locale: Locale }) {
  const shown = (points ?? []).map((point) => point.trim()).filter(Boolean);
  if (shown.length === 0) return null;
  return (
    <section aria-label={TLDR_LABELS[locale]} className="mt-6 rounded-xl border border-l-4 border-l-[#f36527] bg-card p-5">
      <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{TLDR_LABELS[locale]}</p>
      <ul className="mt-3 space-y-2">
        {shown.map((point, index) => (
          <li key={`${index}:${point}`} className="flex items-start gap-2.5 leading-7">
            <span aria-hidden="true" className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-[#f36527]" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
