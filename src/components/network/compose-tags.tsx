"use client";

import { useId, useState } from "react";

import type { MentionRef } from "@/lib/club/mention-rules";
import { TAGS_MAX } from "@/lib/club/tag-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { format } from "@/lib/i18n/format";

import { ComposerIcon } from "./composer-icon";
import { SuggestionRow, useBusinessSuggestions } from "./mention-box";

import "./network-dec22.css";

/**
 * The post window's "Tag businesses" (22 Dec 2026): a search box with the same suggestions as @mentions, the
 * chosen businesses as chips (x takes one off), up to TAGS_MAX. Never the author itself. The post's head then
 * shows "Author & Tagged" (post-tags.tsx); the server checks every one again (lib/club/post-tags.ts).
 */
export function ComposeTags({ id, locale, tags, onTags, authorId }: { id: string; locale: Locale; tags: readonly MentionRef[]; onTags: (tags: MentionRef[]) => void; authorId: string | null }) {
  const words = DEC22_NETWORK_COPY[locale].tag;
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const full = tags.length >= TAGS_MAX;
  const query = open && !full && text.trim() ? text.trim() : null;
  const { items: found, loading } = useBusinessSuggestions(query);
  const items = found.filter((item) => item.id !== authorId && !tags.some((tag) => tag.id === item.id));
  const shown = query !== null && (loading || items.length > 0 || query.length >= 2);

  const add = (item: { id: string; businessName: string }) => {
    if (full) return;
    onTags([...tags, { id: item.id, name: item.businessName }]);
    setText("");
    setActive(0);
  };

  return (
    <div className="n17-field n22-tags">
      <label htmlFor={`${id}-tags`}>{words.label}</label>
      {tags.length > 0 ? (
        <ul className="n22-tag-chips">
          {tags.map((tag) => (
            <li key={tag.id}>
              <span>{tag.name}</span>
              <button type="button" aria-label={format(words.remove, { name: tag.name })} onClick={() => onTags(tags.filter((other) => other.id !== tag.id))}>
                <ComposerIcon name="close" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="n22-mention-box">
        <input
          id={`${id}-tags`}
          type="search"
          autoComplete="off"
          value={text}
          disabled={full}
          placeholder={full ? format(words.full, { n: TAGS_MAX }) : words.search}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={shown ? listId : undefined}
          aria-activedescendant={shown && items[active] ? `${listId}-${active}` : undefined}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && shown) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && items.length) {
              event.preventDefault();
              setActive((index) => (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
            } else if (event.key === "Enter") {
              // Enter chooses; it never sends the post from here.
              event.preventDefault();
              if (shown && items.length) add(items[active] ?? items[0]);
            }
          }}
        />
        {shown ? (
          <ul className="n22-mention-list" id={listId} role="listbox" aria-label={words.label}>
            {items.length === 0 ? (
              <li className="n22-mention-empty" role="presentation">
                {loading ? DEC22_NETWORK_COPY[locale].mention.searching : DEC22_NETWORK_COPY[locale].mention.none}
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
                  onClick={() => add(item)}
                >
                  <SuggestionRow item={item} />
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
      <p className="n17-hint">{full ? format(words.full, { n: TAGS_MAX }) : words.hint}</p>
    </div>
  );
}
