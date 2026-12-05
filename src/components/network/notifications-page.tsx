import Link from "next/link";

import { ENGAGE_PATHS, RP_LEVELS, type MilestoneId } from "@/lib/club/engage-config";
import { messagesPath, profilePath } from "@/lib/club/links";
import { postPath } from "@/lib/club/post-rules";
import type { NotificationView } from "@/lib/club/notifications";
import { timeAgo } from "@/lib/club/time";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

import { AppFrame, NoProfile } from "./app-frame";
import { MarkAllReadButton, NotificationLink } from "./engage-buttons";
import { EngageIcon, type EngageIconName } from "./engage-icon";

/**
 * /network/notifications (design notificationsPage): All / Unread, "Mark
 * all as read", one row per notification (upvotes, comments, replies,
 * messages, level-ups, rewards, validated referrals, a verified domain);
 * opening one marks it read.
 */

const ICONS: Record<NotificationView["kind"], EngageIconName> = {
  post_upvote: "up",
  comment: "message",
  reply: "message",
  message: "messages",
  level_up: "award",
  reward: "gift",
  referral: "users",
  verified: "shield",
};

export function notificationWords(item: NotificationView, locale: Locale): { title: string; text: string | null; href: string } {
  const copy = ENGAGE_COPY[locale];
  const k = copy.notifications.kinds;
  const name = item.actor?.businessName ?? copy.notifications.someone;
  // A post's notifications open its discussion page (comments and replies at the thread).
  const postHref = item.postId ? `${postPath(locale, item.postId)}${item.kind === "comment" || item.kind === "reply" ? "#commentsSection" : ""}` : profilePath(locale, item.handle);
  switch (item.kind) {
    case "post_upvote":
      return { title: format(k.post_upvote, { name }), text: null, href: postHref };
    case "comment":
      return { title: format(k.comment, { name }), text: null, href: postHref };
    case "reply":
      return { title: format(k.reply, { name }), text: null, href: postHref };
    case "message":
      return { title: format(k.message, { name }), text: null, href: messagesPath(item.actor?.handle) };
    case "level_up": {
      const index = Math.max(0, Math.min(RP_LEVELS.length - 1, Number(item.data.level) || 0));
      return { title: format(k.level_up, { level: index + 1 }), text: format(k.level_upText, { name: copy.levels[RP_LEVELS[index].key].name }), href: ENGAGE_PATHS.reputation };
    }
    case "reward": {
      const milestone = copy.rewards.milestones[String(item.data.milestone) as MilestoneId];
      return { title: k.reward, text: milestone ? format(k.rewardText, { reward: milestone.reward }) : null, href: ENGAGE_PATHS.reputation };
    }
    case "referral":
      return { title: k.referral, text: format(k.referralText, { amount: Number(item.data.amount) || 0 }), href: ENGAGE_PATHS.reputation };
    case "verified":
      return { title: k.verified, text: format(k.verifiedText, { domain: String(item.data.domain ?? "") }), href: ENGAGE_PATHS.verify };
  }
}

export function NotificationsView({ locale, items, unread, filter, hasProfile, now = new Date() }: { locale: Locale; items: NotificationView[]; unread: number; filter: "all" | "unread"; hasProfile: boolean; now?: Date }) {
  const copy = ENGAGE_COPY[locale];
  const n = copy.notifications;
  const feed = NETWORK_COPY[locale].feed;
  return (
    <AppFrame eyebrow={NETWORK_COPY[locale].network} title={n.title} subtitle={n.subtitle} action={hasProfile ? <MarkAllReadButton label={n.markAll} /> : undefined}>
      {!hasProfile ? (
        <NoProfile copy={copy} />
      ) : (
        <div className="panel" style={{ overflow: "hidden" }}>
          <div className="tabs" style={{ padding: "0 18px" }}>
            <Link className={filter === "all" ? "active" : ""} href={ENGAGE_PATHS.notifications}>
              {n.all}
            </Link>
            <Link className={filter === "unread" ? "active" : ""} href={`${ENGAGE_PATHS.notifications}?filter=unread`}>
              {format(n.unread, { count: unread })}
            </Link>
          </div>
          {items.length ? (
            items.map((item) => {
              const words = notificationWords(item, locale);
              return (
                <NotificationLink key={item.id} id={item.id} href={words.href} unread={!item.read}>
                  <div className="notice-icon">
                    <EngageIcon name={ICONS[item.kind] ?? "bell"} />
                  </div>
                  <div className="grow">
                    <b>{words.title}</b>
                    {words.text ? <p>{words.text}</p> : null}
                    <time>{timeAgo(item.createdAt, now, feed)}</time>
                  </div>
                  {!item.read ? <span className="unread-dot" /> : null}
                </NotificationLink>
              );
            })
          ) : (
            <div className="empty">
              <EngageIcon name="bell" />
              <h3>{n.emptyUnreadTitle}</h3>
              <p>{filter === "unread" ? n.emptyUnreadBody : n.emptyAllBody}</p>
            </div>
          )}
        </div>
      )}
    </AppFrame>
  );
}
