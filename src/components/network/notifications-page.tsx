import Link from "next/link";

import { COLLAB_PATH, ENGAGE_PATHS, RP_AWARDS, RP_LEVELS, type MilestoneId } from "@/lib/club/engage-config";
import { EDIT_PROFILE_PATH, messagesPath, profilePath } from "@/lib/club/links";
import { postPath } from "@/lib/club/post-rules";
import type { NotificationView } from "@/lib/club/notifications";
import { ANALYTICS_PATH, CLUB_PRODUCTS, isClubProductId, PRO_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import { timeAgo } from "@/lib/club/time";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { POINTS_COPY } from "@/lib/i18n/network-points";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import { AppFrame, NoProfile } from "./app-frame";
import { MarkAllReadButton, NotificationLink } from "./engage-buttons";
import { EngageIcon, type EngageIconName } from "./engage-icon";

/**
 * /network/notifications (design notificationsPage): All / Unread, "Mark
 * all as read", one row per notification (upvotes, comments, replies,
 * messages, level-ups, rewards, validated referrals, a verified domain, a
 * new follower, the welcome, Network Pro switched on, a campaign created,
 * the weekly visibility report, feedback received on the profile, a
 * collaboration request and its confirmation, Contributor of the week);
 * opening one marks it read. A post's
 * notification opens the post's own page (/post/<id>).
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
  follow: "users",
  welcome: "gift",
  pro_activated: "sparkle",
  campaign_created: "rocket",
  weekly_report: "chart",
  feedback: "message",
  collab_request: "handshake",
  collab_confirmed: "handshake",
  weekly_award: "trophy",
  connection_request: "handshake",
  connection_accepted: "handshake",
  grow_ending: "clock",
  mention: "message",
  tag: "users",
};

export function notificationWords(item: NotificationView, locale: Locale): { title: string; text: string | null; href: string } {
  const copy = ENGAGE_COPY[locale];
  const k = copy.notifications.kinds;
  const name = item.actor?.businessName ?? (String(item.data.name ?? "") || copy.notifications.someone);
  const shell = SHELL_COPY[locale].notifications;
  // A post's notifications open its discussion page (comments and replies at the thread).
  const postHref = item.postId ? `${postPath(locale, item.postId)}${item.kind === "comment" || item.kind === "reply" ? "#commentsSection" : ""}` : profilePath(locale, item.handle);
  switch (item.kind) {
    case "post_upvote":
      return { title: format(k.post_upvote, { name }), text: null, href: postHref };
    case "comment":
      return { title: format(k.comment, { name }), text: null, href: postHref };
    case "reply": {
      // A reply on the blog carries its page (lib/blog/engagement.ts); on the Network it is the post's.
      const page = String(item.data.path ?? "");
      return { title: format(k.reply, { name }), text: null, href: /^\/(?!\/)/.test(page) ? page : postHref };
    }
    case "message":
      return { title: format(k.message, { name }), text: null, href: messagesPath(item.actor?.handle) };
    case "level_up": {
      const index = Math.max(0, Math.min(RP_LEVELS.length - 1, Number(item.data.level) || 0));
      return { title: format(k.level_up, { level: index + 1 }), text: format(k.level_upText, { name: copy.levels[RP_LEVELS[index].key].name }), href: ENGAGE_PATHS.reputation };
    }
    case "mention": {
      const words = DEC22_NETWORK_COPY[locale].mention;
      return { title: format(words.notice, { name }), text: item.data.on === "comment" ? words.inComment : words.inPost, href: `${postHref}${item.data.on === "comment" ? "#commentsSection" : ""}` };
    }
    case "tag": {
      const words = DEC22_NETWORK_COPY[locale].tag;
      return { title: format(words.notice, { name }), text: words.noticeText, href: postHref };
    }
    case "grow_ending": {
      const words = POINTS_COPY[locale].notification;
      const day = String(item.data.day ?? "");
      const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? formatDate(new Date(`${day}T00:00:00Z`), locale, { day: "numeric", month: "long", timeZone: "UTC" }) : "";
      return { title: words.title, text: format(words.text, { date }), href: "/earn-credits#points" };
    }
    case "reward": {
      const reward = copy.rewards[String(item.data.milestone) as MilestoneId] as string | undefined;
      return { title: k.reward, text: reward ? format(k.rewardText, { reward }) : null, href: ENGAGE_PATHS.reputation };
    }
    case "referral":
      return { title: k.referral, text: format(k.referralText, { amount: Number(item.data.amount) || 0 }), href: ENGAGE_PATHS.reputation };
    case "verified":
      return { title: k.verified, text: format(k.verifiedText, { domain: String(item.data.domain ?? "") }), href: ENGAGE_PATHS.verify };
    case "follow":
      return {
        title: shell.follow,
        text: format(shell.followText, { name, profile: `@${item.handle}` }),
        href: item.actor ? profilePath(locale, item.actor.handle) : profilePath(locale, item.handle),
      };
    case "welcome":
      return { title: shell.welcome, text: shell.welcomeText, href: EDIT_PROFILE_PATH };
    case "pro_activated":
      return { title: shell.proActivated, text: shell.proActivatedText, href: PRO_PATH };
    case "campaign_created": {
      const product = String(item.data.product ?? "");
      const offers = NETWORK_PAY_COPY[locale].promote.offers as Record<string, { title: string } | undefined>;
      const offer = offers[product]?.title ?? product;
      const review = isClubProductId(product) && CLUB_PRODUCTS[product].kind === "request";
      return { title: shell.campaign, text: format(review ? shell.campaignReview : shell.campaignText, { offer }), href: PROMOTE_PATH };
    }
    case "weekly_report":
      return {
        title: shell.weekly,
        text: format(shell.weeklyText, { views: formatNumber(Number(item.data.views) || 0, locale), clicks: formatNumber(Number(item.data.clicks) || 0, locale) }),
        href: ANALYTICS_PATH,
      };
    case "feedback":
      return { title: shell.feedback, text: format(shell.feedbackText, { name, profile: `@${item.handle}` }), href: `${profilePath(locale, item.handle)}?tab=feedback#profileFeedbackPanel` };
    case "collab_request":
      return { title: shell.collabRequest, text: format(shell.collabRequestText, { name, title: String(item.data.title ?? "") }), href: COLLAB_PATH };
    case "collab_confirmed":
      return { title: shell.collabConfirmed, text: format(shell.collabConfirmedText, { name, title: String(item.data.title ?? "") }), href: COLLAB_PATH };
    case "weekly_award":
      return {
        title: shell.weeklyAward,
        text: format(shell.weeklyAwardText, { profile: `@${item.handle}`, amount: formatNumber(RP_AWARDS.weekly.amount, locale) }),
        href: ENGAGE_PATHS.reputation,
      };
    // The other business's profile: its Connect button answers a request.
    case "connection_request":
    case "connection_accepted": {
      const words = DEC17_NETWORK_COPY[locale].notices;
      const asked = item.kind === "connection_request";
      return {
        title: asked ? words.request : words.accepted,
        text: format(asked ? words.requestText : words.acceptedText, { name, profile: `@${item.handle}` }),
        href: profilePath(locale, item.actor?.handle ?? item.handle),
      };
    }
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
