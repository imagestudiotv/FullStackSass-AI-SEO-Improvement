"use client";

import { useId, useState } from "react";

import { countrySuggestions } from "@/lib/club/countries";

import { Icon } from "./icon";

/**
 * "Country / location" with suggestions (the design's countryField and
 * showCountrySuggestions): up to eight matches, names that start with the
 * typed text first; arrows and Enter choose one. Free text stays allowed.
 */
export function CountryField({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const found = open ? countrySuggestions(value) : [];
  const choose = (country: string) => {
    onChange(country);
    setOpen(false);
    setActive(-1);
  };
  return (
    <div className="field country-field">
      <label htmlFor="f-country">{label} *</label>
      <div className="country-input-wrap">
        <input
          id="f-country"
          name="country"
          value={value}
          required
          maxLength={60}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={found.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(event) => {
            if (!found.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive((current) => (event.key === "ArrowDown" ? (current + 1) % found.length : (current - 1 + found.length) % found.length));
            } else if (event.key === "Enter" && active >= 0) {
              event.preventDefault();
              choose(found[active]);
            } else if (event.key === "Escape") setOpen(false);
          }}
        />
        <div id={listId} className="country-suggestions" role="listbox" hidden={found.length === 0}>
          {found.map((country, index) => (
            <button
              key={country}
              id={`${listId}-${index}`}
              type="button"
              className="country-suggestion"
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(country)}
            >
              <Icon name="pin" className="sm" />
              {country}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
