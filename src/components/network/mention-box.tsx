"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from "react";

import { insertMention, mentionQuery, mentionsInText, MENTIONS_MAX, type MentionRef } from "@/lib/club/mention-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";

import { Avatar } from "./avatar";

import "./network-dec22.css";

/**
 * A text box that takes @mentions (22 Dec 2026, like Facebook): typing "@" and a letter or more asks
 * /api/network/mention for businesses (after a short pause), shown under the box; Up/Down and Enter or
 * Tab choose one, Escape closes, a click or a tap chooses too. The chosen business is written as
 * "@Business name" and kept in `mentions`; the post or comment is sent with tokens
 * (lib/club/mention-rules.ts encodeMentions), and the server checks every one again.
 */

export type Suggestion = { id: string; handle: string; businessName: string; logoUrl: string | null; category: string | null };

const PAUSE_MS = 220;

/** The businesses /api/network/mention offers for `query` (after a short pause; null: none asked). The latest answer wins. */
export function useBusinessSuggestions(query: string | null): { items: Suggestion[]; loading: boolean } {
  const asked = useRef(0);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const ticket = ++asked.current;
    if (!query) return;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/network/mention?q=${encodeURIComponent(query)}`, { headers: { Accept: "application/json" } });
        const data = response.ok ? ((await response.json()) as { profiles?: Suggestion[] }) : { profiles: [] };
        if (ticket === asked.current) setItems(Array.isArray(data.profiles) ? data.profiles : []);
      } catch {
        if (ticket === asked.current) setItems([]);
      } finally {
        if (ticket === asked.current) setLoading(false);
      }
    }, PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);
  return { items: query ? items : [], loading: query ? loading : false };
}

/** One suggestion row (the mention list and the tag search share it). */
export function SuggestionRow({ item }: { item: Suggestion }) {
  return (
    <>
      <Avatar name={item.businessName} handle={item.handle} logoUrl={item.logoUrl} size="small" />
      <span>
        <b>{item.businessName}</b>
        <small>
          @{item.handle}
          {item.category ? ` · ${item.category}` : ""}
        </small>
      </span>
    </>
  );
}

export function MentionBox({
  value,
  onValue,
  mentions,
  onMentions,
  locale,
  ...textarea
}: {
  value: string;
  onValue: (text: string) => void;
  mentions: readonly MentionRef[];
  onMentions: (mentions: MentionRef[]) => void;
  locale: Locale;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const words = DEC22_NETWORK_COPY[locale].mention;
  const listId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<{ start: number; query: string } | null>(null);
  const { items, loading } = useBusinessSuggestions(query?.query ?? null);
  const [active, setActive] = useState(0);
  const [caretTo, setCaretTo] = useState<number | null>(null);
  const open = query !== null;

  const look = (text: string, caret: number) => {
    const found = mentionQuery(text, caret);
    // No more suggestions once the text holds the most mentions a post may have.
    const full = mentionsInText(text, mentions).length >= MENTIONS_MAX;
    const next = found && !full ? found : null;
    if (next?.query !== query?.query) setActive(0);
    setQuery(next);
  };

  useEffect(() => {
    if (caretTo === null || !box.current) return;
    box.current.focus();
    box.current.setSelectionRange(caretTo, caretTo);
    setCaretTo(null);
  }, [caretTo]);

  const choose = (item: Suggestion) => {
    if (!query || !box.current) return;
    const caret = box.current.selectionStart ?? value.length;
    const next = insertMention(value, query.start, caret, item.businessName);
    onValue(next.text);
    onMentions(mentionsInText(next.text, [...mentions, { id: item.id, name: item.businessName }]));
    setQuery(null);
    setCaretTo(next.caret);
  };

  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || items.length === 0) {
      if (open && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setQuery(null);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      choose(items[active] ?? items[0]);
    } else if (event.key === "Escape") {
      // Closes the list only, not the window around it.
      event.preventDefault();
      event.stopPropagation();
      setQuery(null);
    }
  };

  const shown = open && (loading || items.length > 0 || query.query.length >= 2);
  return (
    <div className="n22-mention-box">
      <textarea
        {...textarea}
        ref={box}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={shown ? listId : undefined}
        aria-activedescendant={shown && items[active] ? `${listId}-${active}` : undefined}
        onChange={(event) => {
          onValue(event.target.value);
          onMentions(mentionsInText(event.target.value, mentions));
          look(event.target.value, event.target.selectionStart ?? event.target.value.length);
        }}
        onSelect={(event) => look(event.currentTarget.value, event.currentTarget.selectionStart ?? 0)}
        onKeyDown={(event) => {
          keys(event);
          textarea.onKeyDown?.(event);
        }}
        onBlur={(event) => {
          // A tap on a suggestion lands first (mousedown keeps the focus); then the list closes.
          window.setTimeout(() => setQuery(null), 150);
          textarea.onBlur?.(event);
        }}
      />
      {shown ? (
        <ul className="n22-mention-list" id={listId} role="listbox" aria-label={words.list}>
          {items.length === 0 ? (
            <li className="n22-mention-empty" role="presentation">
              {loading ? words.searching : words.none}
            </li>
          ) : (
            items.map((item, index) => (
              <li
                key={item.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "active" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(item)}
              >
                <SuggestionRow item={item} />
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
