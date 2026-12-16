import type { Metadata } from "next";
import Link from "next/link";

import { Avatar } from "@/components/network/avatar";
import { Icon } from "@/components/network/icon";
import { MessageForm, ReportMessageButton } from "@/components/network/message-form";
import { requireSession } from "@/lib/auth-guard";
import { explorePath, messagesPath, profilePath } from "@/lib/club/links";
import { listConversation, listThreads, markConversationRead, messageQuota } from "@/lib/club/messages";
import { messagePosts } from "@/lib/club/opportunities";
import { actingProfile, ownedProfiles } from "@/lib/club/ownership";
import { PRO_PATH } from "@/lib/club/pay-config";
import { planLabel } from "@/lib/club/plan-label";
import { postPath } from "@/lib/club/post-rules";
import { getProfileByHandle } from "@/lib/club/profiles";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format, formatDate } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import "@/components/network/network.css";
import "@/components/network/network-dec12.css";

/**
 * /network/messages - the member's Network inbox (the design's
 * messagesPage): conversations, one open, the daily quota (Free 10, paid
 * 30; lib/club/messages.ts) and the form. ?with=<handle> opens or starts a
 * conversation; ?as=<profile id> sends as another of one's profiles. An
 * answer to a Business Opportunity names it (16 Dec 2026).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Messages | RepGet Network" };

type Props = { searchParams: Promise<{ with?: string; as?: string }> };

export default async function NetworkMessagesPage({ searchParams }: Props) {
  const session = await requireSession();
  const userId = session.user.id;
  const [locale, search] = await Promise.all([resolveAppLocale(userId), searchParams]);
  const copy = NETWORK_COPY[locale];
  const acting = await actingProfile(userId, search.as ?? null);
  const owned = acting ? await ownedProfiles(userId) : [];

  if (!acting) {
    return (
      <div className="rgn rgn-in-app">
        <div className="rgn-app">
          <div className="page-head">
            <div>
              <div className="eyebrow">{copy.network}</div>
              <h1>{copy.messages.title}</h1>
              <p>{copy.messages.noProfile}</p>
            </div>
          </div>
          <Link className="btn primary" href="/websites/new">
            <Icon name="plus" /> {copy.edit.addWebsite}
          </Link>
        </div>
      </div>
    );
  }

  const threads = await listThreads(acting.id);
  const wanted = search.with ? await getProfileByHandle(String(search.with).toLowerCase()) : null;
  const otherFromThread = threads[0] ?? null;
  const other =
    wanted && wanted.id !== acting.id && wanted.visibility === "visible"
      ? { profileId: wanted.id, handle: wanted.handle, businessName: wanted.businessName, logoUrl: wanted.logoUrl }
      : otherFromThread;
  const conversation = other ? await listConversation(acting.id, other.profileId) : [];
  if (other) await markConversationRead(acting.id, other.profileId);
  const [quota, plan, answered] = await Promise.all([
    messageQuota(acting.id),
    planLabel(acting.id).catch(() => null),
    messagePosts(conversation.map((message) => message.id)).catch(() => new Map<string, { postId: string; title: string }>()),
  ]);
  const planWords = SHELL_COPY[locale].messages;
  const planName = plan ? format(planWords.plan, { plan: plan.kind === "plan" ? plan.name : plan.kind === "pro" ? planWords.pro : planWords.free }) : undefined;
  const list = other && !threads.some((thread) => thread.profileId === other.profileId) ? [{ ...other, lastBody: copy.messages.start, lastAt: new Date(), unread: 0 }, ...threads] : threads;

  return (
    <div className="rgn rgn-in-app">
      <div className="rgn-app">
        <div className="page-head">
          <div>
            <div className="eyebrow">{copy.network}</div>
            <h1>{copy.messages.title}</h1>
            <p>{copy.messages.subtitle}</p>
          </div>
          <Link className="btn" href={explorePath(locale)}>
            <Icon name="users" /> {copy.messages.findPeople}
          </Link>
        </div>
        {owned.length > 1 ? (
          <form className="rgn-filters" method="get">
            <label className="muted small" htmlFor="as">
              {copy.messages.as}
            </label>
            <select id="as" className="sort" name="as" defaultValue={acting.id}>
              {owned.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.businessName} (@{profile.handle})
                </option>
              ))}
            </select>
            <button type="submit" className="btn sm">
              OK
            </button>
          </form>
        ) : null}
        {list.length === 0 || !other ? (
          <div className="panel empty">
            <Icon name="message" />
            <h3>{copy.messages.noneTitle}</h3>
            <p>{copy.messages.noneBody}</p>
            <Link className="btn primary" href={explorePath(locale)}>
              {copy.messages.exploreProfiles}
            </Link>
          </div>
        ) : (
          <div className="panel inbox-grid">
            <div className="threadlist">
              {list.map((thread) => (
                <Link key={thread.profileId} className={`thread ${thread.profileId === other.profileId ? "active" : ""}`} href={`${messagesPath(thread.handle)}${search.as ? `&as=${encodeURIComponent(search.as)}` : ""}`}>
                  <Avatar name={thread.businessName} handle={thread.handle} logoUrl={thread.logoUrl} size="small" round />
                  <div className="grow">
                    <b>{thread.businessName}</b>
                    <div className="last">{thread.lastBody}</div>
                  </div>
                  {thread.unread ? <span className="navcount">{thread.unread}</span> : null}
                </Link>
              ))}
            </div>
            <div className="chat">
              <div className="chat-header row">
                <Avatar name={other.businessName} handle={other.handle} logoUrl={other.logoUrl} size="small" round />
                <div className="grow">
                  <b>{other.businessName}</b>
                  <div className="muted small">@{other.handle}</div>
                </div>
                <Link className="btn sm" href={profilePath(locale, other.handle)}>
                  {copy.messages.viewProfile}
                </Link>
              </div>
              <div className="chat-messages" id="chatMessages">
                {conversation.map((message) => {
                  const about = answered.get(message.id);
                  return (
                    <div key={message.id} className={`bubble ${message.mine ? "me" : ""}`}>
                      {about ? (
                        <Link className="textlink small" style={{ display: "block", marginBottom: 5 }} href={postPath(locale, about.postId)}>
                          {format(DEC17_OPPORTUNITIES_COPY[locale].inbox, { title: about.title })}
                        </Link>
                      ) : null}
                      <span style={{ whiteSpace: "pre-line" }}>{message.body}</span>
                      <div className="muted small" style={{ fontSize: 10, marginTop: 5 }}>
                        {formatDate(message.createdAt, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        {message.mine ? null : (
                          <>
                            {" · "}
                            <ReportMessageButton messageId={message.id} label={copy.messages.report} doneLabel={copy.messages.reportedMessage} reported={message.reported} />
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <MessageForm
                toProfileId={other.profileId}
                asProfileId={acting.id}
                initialQuota={quota}
                upgradeHref={`${PRO_PATH}?offer=pro`}
                planLabel={planName}
                copy={{ ...copy.messages, errors: copy.messages.errors }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
