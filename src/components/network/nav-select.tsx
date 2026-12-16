"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** A select whose choice is another address (Business Rankings' period): the server draws the rest. */
export function NavSelect({ value, options, label, className }: { value: string; options: { value: string; label: string; href: string }[]; label: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select
      key={value}
      className={className}
      aria-label={label}
      aria-busy={pending}
      defaultValue={value}
      onChange={(event) => {
        const href = options.find((option) => option.value === event.target.value)?.href;
        if (href) start(() => router.push(href, { scroll: false }));
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
