import Link from "next/link";
import type { ReactNode } from "react";

import type { CollabView } from "@/lib/club/collaborations";
import { explorePath, profilePath } from "@/lib/club/links";
import type { OwnedProfile } from "@/lib/club/ownership";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

import { AppFrame, ProfilePicker } from "./app-frame";
import { Avatar } from "./avatar";
import { CollabRequestForm, CollabRespondButtons, CollabReviewForm, CollabWithdrawButton } from "./collab-forms";
import { EngageIcon } from "./engage-icon";

/**
 * /network/collaborations - the flow behind the reputation task "Complete a
 * collaboration" (+150 Reputation; design rpTaskList: "Mutual confirmation
 * and review required."): ask a partner, the requests waiting for this
 * profile's confirmation, the ones it sent, the confirmed ones waiting for
 * reviews, and the completed ones. Data: lib/club/collaborations.ts.
 */
export function CollaborationsView({ locale, owned, profile, items, partner }: { locale: Locale; owned: OwnedProfile[]; profile: OwnedProfile; items: CollabView[]; partner: string }) {
  const copy = GROWTH_COPY[locale].collab;
  const date = (value: Date) => formatDate(value, locale, { day: "numeric", month: "short", year: "numeric" });
  const incoming = items.filter((item) => item.side === "partner" && item.status === "pending");
  const outgoing = items.filter((item) => item.side === "requester" && (item.status === "pending" || item.status === "declined" || item.status === "cancelled"));
  const active = items.filter((item) => item.status === "confirmed" && !item.completedAt);
  const done = items.filter((item) => item.completedAt);
  const who = (item: CollabView) => (
    <Link className="row" href={profilePath(locale, item.other.handle)}>
      <Avatar name={item.other.businessName} handle={item.other.handle} logoUrl={item.other.logoUrl} size="small" />
      <b>{item.other.businessName}</b>
    </Link>
  );
  const section = (title: string, list: CollabView[], render: (item: CollabView) => ReactNode) =>
    list.length ? (
      <div className="panel pad">
        <div className="section-head">
          <h3>{title}</h3>
          <span className="chip neutral">{list.length}</span>
        </div>
        <div className="rp-history">
          {list.map((item) => (
            <div className="rp-history-row" key={item.id} style={{ alignItems: "flex-start" }}>
              <div className="grow">
                {who(item)}
                <div className="muted small" style={{ marginTop: 4 }}>
                  {item.title} · {date(item.createdAt)}
                </div>
                {render(item)}
              </div>
            </div>
          ))}
        </div>
      </div>
    ) : null;
  return (
    <AppFrame
      eyebrow={NETWORK_COPY[locale].network}
      title={copy.title}
      subtitle={copy.subtitle}
      action={
        <Link className="btn" href={explorePath(locale)}>
          <EngageIcon name="handshake" /> {copy.findPartners}
        </Link>
      }
    >
      <ProfilePicker owned={owned} current={profile.id} label={NETWORK_COPY[locale].messages.as} />
      <div className="rp-layout">
        <section className="stack">
          {section(copy.incoming, incoming, (item) => (
            <div style={{ marginTop: 10 }}>
              <CollabRespondButtons collaborationId={item.id} copy={copy} />
            </div>
          ))}
          {section(copy.active, active, (item) => (
            <>
              {item.theirReview ? (
                <p className="small" style={{ marginTop: 8 }}>
                  <b>{format(copy.theirReview, { name: item.other.businessName })}:</b> {item.theirReview}
                </p>
              ) : (
                <p className="muted small" style={{ marginTop: 8 }}>
                  {format(copy.waitingReview, { name: item.other.businessName })}
                </p>
              )}
              <CollabReviewForm collaborationId={item.id} name={item.other.businessName} initial={item.myReview ?? ""} copy={copy} />
            </>
          ))}
          {section(copy.done, done, (item) => (
            <>
              <div className="green small" style={{ marginTop: 6 }}>
                <EngageIcon name="checkcircle" className="sm" /> {format(copy.completedOn, { date: item.completedAt ? date(item.completedAt) : "" })}
              </div>
              {item.theirReview ? (
                <p className="small" style={{ marginTop: 6 }}>
                  <b>{format(copy.theirReview, { name: item.other.businessName })}:</b> {item.theirReview}
                </p>
              ) : null}
            </>
          ))}
          {section(copy.outgoing, outgoing, (item) => (
            <div className="row flexwrap" style={{ marginTop: 8 }}>
              <span className={`chip ${item.status === "pending" ? "purple" : "neutral"}`}>{copy.statuses[item.status]}</span>
              {item.status === "pending" ? <CollabWithdrawButton collaborationId={item.id} copy={copy} /> : null}
            </div>
          ))}
          {items.length === 0 ? (
            <div className="panel empty">
              <EngageIcon name="handshake" />
              <p>{copy.empty}</p>
              <Link className="btn primary" href={explorePath(locale)}>
                <EngageIcon name="compass" /> {copy.findPartners}
              </Link>
            </div>
          ) : null}
        </section>
        <aside className="stack">
          <div className="panel pad">
            <div className="section-head">
              <h3>{copy.requestTitle}</h3>
              <span className="rp-reward">+150</span>
            </div>
            <CollabRequestForm asProfileId={profile.id} partner={partner} copy={copy} />
          </div>
          <div className="panel pad">
            <p className="sub small">{copy.fair}</p>
          </div>
        </aside>
      </div>
    </AppFrame>
  );
}
