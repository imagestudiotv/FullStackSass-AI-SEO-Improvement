import { format } from "@/lib/i18n/format";
import type { NetworkCopy } from "@/lib/i18n/network";

/** "2h ago", "Yesterday", "3 days ago" in the page's language, as the design's post meta (computed on the server). */
export function timeAgo(at: Date, now: Date, copy: NetworkCopy["feed"]): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60_000));
  if (minutes < 1) return copy.justNow;
  if (minutes < 60) return format(copy.minutes, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return format(copy.hours, { count: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return copy.yesterday;
  return format(copy.days, { count: days });
}
