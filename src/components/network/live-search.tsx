"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Icon } from "./icon";

/** How long after the last key the list is asked again. */
const TYPING_MS = 350;

/**
 * The search box of Business Opportunities and of the feed's "Explore
 * businesses" (16 Dec 2026 design .feed-directory-search): the list follows
 * what is typed, and the words are in the address, so a search can be
 * shared. Without the page's scripts it is a plain form.
 */
export function LiveSearch({
  action,
  q,
  hidden,
  placeholder,
  label,
  button,
}: {
  /** The page's address without its query. */
  action: string;
  /** The words the list on the page was read with. */
  q: string;
  /** What the address keeps besides the words. */
  hidden: Record<string, string | undefined>;
  placeholder: string;
  label: string;
  /** For readers without scripts and for assistive technology. */
  button: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [pending, start] = useTransition();
  const timer = useRef<number | undefined>(undefined);
  // The words asked for and not yet answered: an answer to an earlier key must not undo the later ones.
  const [asked, setAsked] = useState<string[]>([]);
  const [answered, setAnswered] = useState(q);
  if (q !== answered) {
    setAnswered(q);
    if (asked.at(-1) === q) setAsked([]);
    else if (!asked.includes(q)) {
      // The list was read again by another control ("Reset filters", a category).
      setAsked([]);
      setValue(q);
    }
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const search = (words: string) => {
    window.clearTimeout(timer.current);
    const next = words.trim();
    if (next === (asked.at(-1) ?? q)) return;
    const params = new URLSearchParams();
    for (const [name, text] of Object.entries(hidden)) if (text) params.set(name, text);
    if (next) params.set("q", next);
    const query = params.toString();
    setAsked((list) => [...list, next]);
    start(() => router.replace(query ? `${action}?${query}` : action, { scroll: false }));
  };

  return (
    <form
      className="n17-live-search"
      role="search"
      method="get"
      action={action}
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        search(value);
      }}
    >
      <Icon name="search" />
      <input
        type="search"
        name="q"
        value={value}
        maxLength={80}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        onChange={(event) => {
          const words = event.target.value;
          setValue(words);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => search(words), TYPING_MS);
        }}
      />
      {Object.entries(hidden).map(([name, text]) => (text ? <input key={name} type="hidden" name={name} value={text} /> : null))}
      <button type="submit" className="n17-sr">
        {button}
      </button>
    </form>
  );
}
