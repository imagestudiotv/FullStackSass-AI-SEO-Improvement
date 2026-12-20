import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { STARTER_COPY, STARTER_REFUSALS, type StarterRefusal } from "@/lib/i18n/starter-plan";

const ISO_DAY = /\d{4}-\d{2}-\d{2}/;

/** "This month's ... The next one opens on 1 February", in the reader's language. */
export function starterUsedText(key: StarterRefusal, opens: Date, locale: Locale): string {
  return format(STARTER_COPY[locale][key], { date: formatDate(opens, locale, { day: "numeric", month: "long", timeZone: "UTC" }) });
}

/** A Starter refusal from the server (lib/i18n/starter-plan.ts starterRefusal) in the reader's language; null for any other text. */
export function localiseStarterMessage(message: string, locale: Locale): string | null {
  const day = ISO_DAY.exec(message)?.[0];
  if (!day) return null;
  const key = STARTER_REFUSALS.find((name) => format(STARTER_COPY.en[name], { date: day }) === message);
  return key ? starterUsedText(key, new Date(`${day}T00:00:00Z`), locale) : null;
}
