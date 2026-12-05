import Link from "next/link";
import type { ReactNode } from "react";

import type { VerifyData } from "@/lib/club/engage-pages";
import { profilePath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

import { AppFrame, ProfilePicker } from "./app-frame";
import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { ModalButton } from "./pay/modal-button";
import { VerifyMethods, type VerifyCopy } from "./verify-panel";

/**
 * /network/verify (design verifyPage + verifyModal): website ownership -
 * connect (the RepGet website), then prove it with a DNS TXT record, a meta
 * tag or a file (checked on the server; lib/club/verification.ts) - and the
 * RepGet badge, the link whose presence keeps a Free profile dofollow
 * (checked weekly, or now). Verification confirms ownership, not a followed
 * backlink. As in the design: the website's integrations link (step 1 and
 * "Connect / manage integration"), the methods in the "Verify your website"
 * dialog, the "Website link visibility" block with "Manage website link"
 * (the "Website link spotlight" dialog), and the link-boost panel on the
 * right - `linkBoost`, the server-rendered pay/link-boost-panel.tsx
 * contents, shown in both places.
 */
export function VerifyView({ locale, data, linkBoost, linkActive = false }: { locale: Locale; data: VerifyData; linkBoost?: ReactNode; linkActive?: boolean }) {
  const copy = ENGAGE_COPY[locale];
  const v = copy.verify;
  const g = GROWTH_COPY[locale].verify;
  const close = NETWORK_PAY_COPY[locale].common.close;
  // Design websiteIntegrationLink: the website's integrations, else the dashboard to pick one.
  const integrations = data.profile.websiteId ? `/websites/${data.profile.websiteId}/integrations` : "/dashboard";
  const words: VerifyCopy = { ...v, generic: copy.common.generic, signin: copy.common.signin, copied: copy.common.copied };
  const state = data.verification;
  const when = (date: Date | null) => (date ? formatDate(date, locale, { day: "numeric", month: "short", year: "numeric" }) : "");
  return (
    <AppFrame
      eyebrow={NETWORK_COPY[locale].network}
      title={v.title}
      subtitle={v.subtitle}
      action={
        <Link className="btn" href={profilePath(locale, data.profile.handle)}>
          <EngageIcon name="external" /> {v.viewProfile}
        </Link>
      }
    >
      <ProfilePicker owned={data.owned} current={data.profile.id} label={NETWORK_COPY[locale].messages.as} />
      <div className="verify-layout">
        <section className="panel pad verify-identity">
          <div className="section-head">
            <h3>{v.ownership}</h3>
            <span className={`chip ${state.verified ? "green" : "neutral"}`}>{state.verified ? v.verified : v.notVerified}</span>
          </div>
          <div className="row" style={{ margin: "20px 0" }}>
            <Avatar name={data.profile.businessName} handle={data.profile.handle} logoUrl={data.profile.logoUrl} size="large" />
            <div className="grow">
              <b>{data.profile.businessName}</b>
              <div className="muted small wrap">{state.domain ?? v.noDomain}</div>
            </div>
            <EngageIcon name="shield" className="xl" />
          </div>
          <p className="sub">{v.intro}</p>
          <div className="steps" style={{ margin: "18px 0" }}>
            <div className="step">
              <div className={`step-number ${data.websiteUrl ? "done" : ""}`.trim()}>{data.websiteUrl ? <EngageIcon name="check" className="sm" /> : "1"}</div>
              <div>
                <h4>{v.step1Title}</h4>
                <p>{data.websiteUrl ? v.step1Body : v.errors.no_domain}</p>
                <Link className="textlink integration-inline" href={integrations}>
                  <EngageIcon name="link" className="sm" /> {g.openIntegrations}
                </Link>
              </div>
            </div>
            <div className="step">
              <div className={`step-number ${state.verified ? "done" : ""}`.trim()}>{state.verified ? <EngageIcon name="check" className="sm" /> : "2"}</div>
              <div>
                <h4>{v.step2Title}</h4>
                <p>{v.step2Body}</p>
              </div>
            </div>
          </div>
          {state.verified && state.verifiedAt ? (
            <p className="rgn-ok" role="status">
              {format(v.verifiedOn, { date: when(state.verifiedAt), method: state.method ? v.methods[state.method] : "" })}
            </p>
          ) : state.lastCheckedAt ? (
            <p className="muted small">{format(v.lastChecked, { date: when(state.lastCheckedAt) })}</p>
          ) : null}
          {state.domain && state.token ? (
            <>
              <ModalButton label={state.verified ? g.methodsButton : g.verifyWebsite} icon="shield" className="btn primary full" title={g.modalTitle} sub={g.modalSub} closeLabel={close}>
                <VerifyMethods profileId={data.profile.id} domain={state.domain} token={state.token} verified={state.verified} copy={words} />
              </ModalButton>
              <Link className="btn integration-button full" href={integrations}>
                <EngageIcon name="link" className="sm" /> {g.manageIntegration}
              </Link>
            </>
          ) : (
            <Link className="btn primary full" href={integrations}>
              <EngageIcon name="link" className="sm" /> {g.connectWebsite}
            </Link>
          )}
          <p className="muted small" style={{ marginTop: 12 }}>
            {v.rpNote}
          </p>
          <div className="divider" />
          <h3>{g.linkTitle}</h3>
          <p className="muted small" style={{ margin: "9px 0 15px" }}>
            {linkActive ? g.linkActive : g.linkFree} {g.linkEnhance}
          </p>
          {linkBoost ? (
            <ModalButton label={g.manageLink} icon="link" className="btn soft full" title={g.linkModalTitle} modalClass="link-boost-modal" closeLabel={close}>
              {linkBoost}
            </ModalButton>
          ) : (
            <Link className="btn soft full" href="/network/link">
              <EngageIcon name="link" /> {g.manageLink}
            </Link>
          )}
        </section>
        <section className="panel pad link-boost-panel">
          {linkBoost ?? (
            <>
              <div className="section-head">
                <h3>{v.badgeTitle}</h3>
                <span className={`chip ${data.badge.ok ? "green" : "neutral"}`}>{data.badge.ok ? v.badgeOk : data.badge.checkedAt ? v.badgeMissing : v.badgeNever}</span>
              </div>
              <p className="muted small" style={{ margin: "9px 0 15px" }}>
                {v.badgeBody}
              </p>
              <Link className="btn soft full" href="/network/link">
                <EngageIcon name="link" /> {g.manageLink}
              </Link>
            </>
          )}
        </section>
      </div>
    </AppFrame>
  );
}
