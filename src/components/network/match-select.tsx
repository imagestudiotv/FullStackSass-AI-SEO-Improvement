"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { switchActingProfileAction } from "@/lib/club/actions";

import { showToast } from "./profile-toast";

/**
 * Business Match's choice of the member's business (design #gh-business).
 * It changes the business the member acts as everywhere, like the menu's
 * switcher: a request to connect is always sent by that one.
 */
export function MatchSelect({ value, options, label, failed, href }: { value: string; options: { id: string; name: string }[]; label: string; failed: string; href: string }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(value);
  const [pending, start] = useTransition();
  return (
    <select
      className="gh-select"
      aria-label={label}
      aria-busy={pending}
      disabled={pending}
      value={chosen}
      onChange={(event) => {
        const next = event.target.value;
        setChosen(next);
        start(async () => {
          const result = await switchActingProfileAction(next).catch(() => null);
          if (!result?.ok) {
            setChosen(value);
            return showToast(failed, "error");
          }
          // Another business has its own matches: from the first again.
          router.replace(href, { scroll: false });
          router.refresh();
        });
      }}
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  );
}
