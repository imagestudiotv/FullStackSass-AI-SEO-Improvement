"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";

import { SCOPE_FILTERS, SEARCH_SCOPES, searchHref, type SearchFilter, type SearchScope, type SearchState } from "@/lib/club/network-search-rules";
import { SEARCH_QUERY_MAX } from "@/lib/club/shell-rules";
import type { NetworkSearchCopy } from "@/lib/i18n/dec17-network-search";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";

import { SEARCH_INPUT_ID, takeSearchFocus } from "./search-focus";
import { SCOPE_ICONS } from "./search-icons";
import { leaveSearch } from "./search-return";
import { ShellIcon, type ShellIconName } from "./shell-icon";

/**
 * Search Network's panel (16 Dec 2026 design, .ns-panel): the field with the
 * "/" hint and its clear button, the tabs with their numbers, the tab's
 * filters and the suggested searches. Every choice is an address
 * (network-search-rules.ts searchHref), so a search can be shared and Back
 * works; the results below are drawn by the server for that address and stay,
 * dimmed, until the next ones arrive. Without script the form and the tabs
 * still work.
 */

const DEBOUNCE_MS = 300;

const FILTER_ICONS: Record<SearchFilter, ShellIconName> = { country: "globe", industry: "compass", intent: "handshake", category: "compass", author: "user", format: "text" };

export type FilterOptions = Partial<Record<SearchFilter, { value: string; label: string }[]>>;
export type WorkspaceCopy = Pick<NetworkSearchCopy, "panelLabel" | "placeholder" | "inputLabel" | "clear" | "submit" | "tabsLabel" | "tabs" | "matches" | "suggestionsLabel" | "suggestions"> & {
  /** Each filter's name and its "all" choice. */
  filters: Record<SearchFilter, { label: string; any: string }>;
  clearFilters: string;
};

const clean = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, SEARCH_QUERY_MAX);

export function SearchWorkspace({
  locale,
  copy,
  state,
  counts,
  options,
  children,
}: {
  locale: Locale;
  copy: WorkspaceCopy;
  state: SearchState;
  /** How many results each tab has, already written in the page's language; null without a query. */
  counts: Record<SearchScope, string> | null;
  options: FilterOptions;
  children: ReactNode;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState(state.q);
  // The query this field last asked for, and the one the page shows: an address it did not ask for (Back, a link) fills the field.
  const [asked, setAsked] = useState(state.q);
  const [seen, setSeen] = useState(state.q);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  if (seen !== state.q) {
    setSeen(state.q);
    if (state.q !== asked) {
      setAsked(state.q);
      setTyped(state.q);
    }
  }

  const go = (next: Partial<SearchState>, how: "push" | "replace" = "push") => {
    const q = clean(next.q ?? typed);
    setAsked(q);
    const href = searchHref(locale, { scope: state.scope, filters: state.filters, ...next, q });
    start(() => (how === "push" ? router.push(href, { scroll: false }) : router.replace(href, { scroll: false })));
  };

  useEffect(() => {
    if (takeSearchFocus()) input.current?.focus();
  }, []);

  useEffect(() => {
    const q = clean(typed);
    if (q === asked) return;
    const timer = setTimeout(() => {
      setAsked(q);
      start(() => router.replace(searchHref(locale, { scope: state.scope, filters: state.filters, q }), { scroll: false }));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed, asked, locale, router, state.scope, state.filters]);

  const clear = () => {
    setTyped("");
    go({ q: "" }, "replace");
    input.current?.focus();
  };

  const openTab = (event: MouseEvent, scope: SearchScope) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    // With what is in the field now, not what the page was drawn for.
    event.preventDefault();
    go({ scope, filters: {} });
  };

  // A profile opened from the results offers "Back to search".
  const opened = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a[href]");
    if (link) leaveSearch(searchHref(locale, state), link.getAttribute("href") ?? "");
  };

  const filters = SCOPE_FILTERS[state.scope];
  return (
    <>
      <section className="panel ns-panel" aria-label={copy.panelLabel}>
        <form
          className="ns-input"
          role="search"
          action={searchHref(locale, {})}
          onSubmit={(event) => {
            event.preventDefault();
            go({}, "replace");
          }}
        >
          <ShellIcon name="search" />
          <input
            ref={input}
            id={SEARCH_INPUT_ID}
            type="search"
            name="q"
            value={typed}
            maxLength={SEARCH_QUERY_MAX}
            placeholder={copy.placeholder}
            aria-label={copy.inputLabel}
            aria-keyshortcuts="/"
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !typed) return;
              event.preventDefault();
              clear();
            }}
          />
          {state.scope === "all" ? null : <input type="hidden" name="type" value={state.scope} />}
          {typed ? (
            <button type="button" className="ns-clear" aria-label={copy.clear} title={copy.clear} onClick={clear}>
              <ShellIcon name="close" />
            </button>
          ) : (
            <kbd className="ns-shortcut" aria-hidden="true">
              /
            </kbd>
          )}
          <button type="submit" className="n17-sr" tabIndex={-1}>
            {copy.submit}
          </button>
        </form>
        <nav className="ns-tabs" aria-label={copy.tabsLabel}>
          {SEARCH_SCOPES.map((scope) => (
            <Link
              key={scope}
              className="ns-tab"
              href={searchHref(locale, { scope, q: state.q })}
              prefetch={false}
              scroll={false}
              aria-current={scope === state.scope ? "page" : undefined}
              onClick={(event) => openTab(event, scope)}
            >
              {scope === "all" ? null : <ShellIcon name={SCOPE_ICONS[scope]} />}
              {copy.tabs[scope]}
              {counts ? (
                <span className="ns-tab-count">
                  <span aria-hidden="true">{counts[scope]}</span>
                  <span className="n17-sr">{format(copy.matches, { count: counts[scope] })}</span>
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        {filters.length > 0 ? (
          <div className="ns-filters">
            {filters.map((name) => (
              <label key={name} className="ns-filter">
                <ShellIcon name={FILTER_ICONS[name]} />
                <select aria-label={copy.filters[name].label} value={state.filters[name] ?? ""} onChange={(event) => go({ filters: { ...state.filters, [name]: event.target.value || undefined } })}>
                  <option value="">{copy.filters[name].any}</option>
                  {(options[name] ?? []).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button type="button" className="ns-reset" onClick={() => go({ filters: {} })}>
              {copy.clearFilters}
            </button>
          </div>
        ) : null}
        {state.scope === "all" && !typed ? (
          <div className="ns-suggestions">
            <span>{copy.suggestionsLabel}</span>
            {copy.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  setTyped(suggestion);
                  go({ q: suggestion });
                }}
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </section>
      <div className={pending ? "ns-output waiting" : "ns-output"} aria-busy={pending} onClickCapture={opened}>
        {children}
      </div>
    </>
  );
}
