"use client";

import { ArrowRight, Globe } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { cleanWebsite } from "@/app/(marketing)/_home/start-field";
import { suggestRows } from "@/app/(marketing)/_home/suggest-rows";
import { suggestSite } from "@/app/(marketing)/growth-plan/actions";
import { SiteIcon } from "@/app/(marketing)/growth-plan/site-icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { brandQuery, brandSearchClientId, searchBrands, type BrandMatch } from "@/lib/websites/brand-search";
import { isNotOwnWebsite } from "@/lib/websites/platform-domains";
import type { SiteCard } from "@/lib/websites/site-card";

/** The homepage field's own words for the same things (start-page.tsx). */
export type WebsiteFieldWords = { label: string; placeholder: string; empty: string; invalid: string; social: string };

/** As the homepage field waits (hero-form.tsx): before the typed site is read, and before companies are searched. */
const SUGGEST_DELAY = 450;
const BRAND_DELAY = 280;

/**
 * The funnel's address field. The same checks and suggestions as the
 * homepage's (hero-form.tsx): the typed site read by our server under the
 * free tools' limits, companies of that name from Brandfetch in the
 * visitor's browser, and no social profiles. A suggestion that does not come
 * changes nothing; onboarding checks the address again.
 */
export function WebsiteField({
  id,
  initial,
  words,
  submit,
  onWebsite,
}: {
  /** The heading that names the field. */
  id: string;
  initial: string;
  words: WebsiteFieldWords;
  submit: string;
  onWebsite: (domain: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [found, setFound] = useState<{ address: string; card: SiteCard | null } | null>(null);
  const [brands, setBrands] = useState<{ query: string; matches: BrandMatch[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const asked = useRef(0);
  const errorId = useId();
  const listId = useId();
  const optionId = useId();

  const lookup = cleanWebsite(value);
  useEffect(() => {
    const ticket = ++asked.current;
    if (!lookup) return;
    const timer = setTimeout(() => {
      suggestSite(lookup)
        .then((card) => {
          if (ticket === asked.current) setFound({ address: lookup, card });
        })
        .catch(() => {});
    }, SUGGEST_DELAY);
    return () => clearTimeout(timer);
  }, [lookup]);

  const clientId = brandSearchClientId();
  const query = clientId ? brandQuery(value) : null;
  useEffect(() => {
    if (!query || !clientId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchBrands(query, clientId, controller.signal).then((matches) => {
        if (!controller.signal.aborted) setBrands({ query, matches });
      });
    }, BRAND_DELAY);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, clientId]);

  const card = found && found.address === lookup ? found.card : null;
  const rows = suggestRows(card && lookup ? { target: lookup, card } : null, brands && brands.query === query ? brands.matches : []);
  const listed = open && !error && rows.length > 0;
  const active = listed && highlighted >= 0 && highlighted < rows.length ? highlighted : -1;

  function refuse(message: string) {
    setError(message);
    input.current?.focus();
  }

  function choose(domain: string) {
    setOpen(false);
    if (isNotOwnWebsite(domain)) return refuse(words.social);
    setError(null);
    onWebsite(domain);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.trim()) return refuse(words.empty);
    if (lookup) return choose(lookup);
    // A name, not an address: the first company of that name, as on the homepage.
    const named = rows.find((row) => row.brand);
    if (named) return choose(named.target);
    refuse(words.invalid);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!listed) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted(active < 0 ? (step > 0 ? 0 : rows.length - 1) : (active + step + rows.length) % rows.length);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(rows[active].target);
    } else if (event.key === "Escape") {
      setOpen(false);
      setHighlighted(-1);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-7">
      <div className="relative">
        <Globe className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={input}
          name="website"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={253}
          placeholder={words.placeholder}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setHighlighted(-1);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          role="combobox"
          aria-labelledby={id}
          aria-autocomplete="list"
          aria-expanded={listed}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${optionId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-14 w-full rounded-2xl border border-input bg-card pr-4 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30 aria-invalid:border-destructive"
        />
        <div
          id={listId}
          role="listbox"
          aria-label={words.label}
          hidden={!listed}
          className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          {listed
            ? rows.map((row, index) => (
                <div
                  key={row.domain}
                  id={`${optionId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  tabIndex={-1}
                  // Keeps the field focused, so the press is not lost to its blur.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(row.target)}
                  className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted", index === active && "bg-muted")}
                >
                  <SiteIcon
                    site={row.icon}
                    host={row.domain}
                    size={26}
                    className="shrink-0 rounded-md data-[tone=light]:bg-neutral-900"
                    letterClassName="flex shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary-strong"
                    sendReferrer={row.brand}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{row.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{row.domain}</span>
                  </span>
                </div>
              ))
            : null}
        </div>
      </div>
      {/* Always in the page, so a screen reader hears the message when it appears. */}
      <div aria-live="polite">
        {error ? (
          <p id={errorId} className="mt-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="mt-4 h-13 w-full rounded-2xl text-base font-semibold">
        {submit}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}
