"use client";

import { useRouter } from "next/navigation";

/** The feed's "Recommended / Latest" (the design's .feed-sort-only select): changes the address, the server sorts. */
export function SortSelect({ value, options, label, hrefs }: { value: string; options: { value: string; label: string }[]; label: string; hrefs: Record<string, string> }) {
  const router = useRouter();
  return (
    <div className="feed-sort-only">
      <select className="sort" aria-label={label} value={value} onChange={(event) => router.push(hrefs[event.target.value] ?? hrefs[options[0].value])}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
