import type { Metadata } from "next";

import { NotificationsView } from "@/components/network/notifications-page";
import { requireSession } from "@/lib/auth-guard";
import { loadNotifications } from "@/lib/club/engage-pages";
import { resolveAppLocale } from "@/lib/i18n/app-locale";

/** /network/notifications - upvotes, comments, messages, level-ups and rewards (docs/network.md, "Wave 2"). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Notifications | RepGet Network" };

type Props = { searchParams: Promise<{ filter?: string }> };

export default async function NetworkNotificationsPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const filter = search.filter === "unread" ? "unread" : "all";
  const data = await loadNotifications(session.user.id, filter === "unread");
  return <NotificationsView locale={locale} items={data.items} unread={data.unread} filter={filter} hasProfile={data.hasProfile} />;
}
