"use client";

import { useSyncExternalStore } from "react";

import type { Locale } from "@/lib/i18n/config";
import { formatDate } from "@/lib/i18n/format";

const subscribe = () => () => {};

/**
 * A moment shown in the reader's own time zone (client, 2026-12-12: the 7-day
 * wins' dates, and admin wanting the exact hour of an article, not a UTC day).
 * The ClientText idea (components/client-text.tsx) for a server component:
 * it takes the instant as a string, not a function, so a page can pass it.
 *
 * The server render and the first client pass show the same text in UTC (so
 * hydration matches and nothing jumps when the zone is UTC anyway); from
 * then on, the reader's zone. `template` places the date in a sentence
 * ("Live since {date}"); `utcTitle` adds the exact UTC moment as a tooltip.
 */
export function LocalTime({
  value,
  locale = "en",
  options,
  template = "{date}",
  utcTitle = false,
  className,
}: {
  /** An ISO instant. */
  value: string;
  locale?: Locale;
  options: Intl.DateTimeFormatOptions;
  template?: string;
  utcTitle?: boolean;
  className?: string;
}) {
  const browser = useSyncExternalStore(subscribe, () => true, () => false);
  const date = formatDate(value, locale, browser ? options : { ...options, timeZone: "UTC" });
  const title = utcTitle ? `${formatDate(value, locale, { ...options, timeZone: "UTC", timeZoneName: "short" })}` : undefined;
  return (
    <time dateTime={value} title={title} className={className}>
      {template.replace("{date}", date)}
    </time>
  );
}
