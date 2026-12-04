import type { Metadata } from "next";
import Link from "next/link";

import { Avatar } from "@/components/network/avatar";
import { BadgeTiles } from "@/components/network/pay/badge-tiles";
import { BuyButtons } from "@/components/network/pay/buy-buttons";
import { CancelRenewalButton } from "@/components/network/pay/cancel-renewal";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { badgeMarkup } from "@/lib/club/badge-markup";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { displayHost } from "@/lib/club/handles";
import { isDofollow, profilePath } from "@/lib/club/links";
import { currentMembership } from "@/lib/club/memberships";
import { CLUB_PRODUCTS, formatEuro, LINK_BOOST_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { getProfileByHandle } from "@/lib/club/profiles";
import { format, formatDate } from "@/lib/i18n/format";
import { siteUrl } from "@/lib/site-url";

/**
 * /network/link - the website-link upgrade (the design's verifyPage link
 * panel and linkBoostContents, with Daniel's offer): dofollow free with the
 * RepGet badge on the member's site (checked weekly), or EUR 4.99 a year /
 * EUR 24.99 forever without it. A paid plan already has it; the admin
 * switch (force nofollow) overrides every source.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Website link | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkLinkPage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, net, locale, profile } = context;
  const page = profile ? await getProfileByHandle(profile.handle) : null;
  const [forced, membership] = page ? await Promise.all([forceNofollowEnabled(), currentMembership(page.id, "dofollow")]) : [false, null];
  const methods = allPayMethods();
  const dofollow = page ? isDofollow({ source: page.dofollowSource, until: page.dofollowUntil }, forced) : false;
  const origin = siteUrl();
  const state = !page
    ? ""
    : forced
      ? net.edit.linkForced
      : !dofollow
        ? net.edit.linkNone
        : page.dofollowSource === "plan"
          ? net.edit.linkPlan
          : page.dofollowSource === "purchase"
            ? net.edit.linkPurchase
            : net.edit.linkBadge;
  const date = (value: Date) => formatDate(value, locale, { day: "numeric", month: "long", year: "numeric" });
  return (
    <PayFrame
      context={context}
      search={search}
      path={LINK_BOOST_PATH}
      title={copy.link.title}
      subtitle={copy.link.subtitle}
      action={
        profile ? (
          <Link className="btn" href={profilePath(locale, profile.handle)}>
            <PayIcon name="external" /> {copy.link.viewProfile}
          </Link>
        ) : null
      }
    >
      {page ? (
        <div className="verify-layout">
          <section className="panel pad verify-identity">
            <div className="section-head">
              <h3>{copy.link.stateTitle}</h3>
              <span className={`chip ${dofollow ? "green" : "neutral"}`}>{dofollow ? "dofollow" : "nofollow"}</span>
            </div>
            <div className="row" style={{ margin: "20px 0" }}>
              <Avatar name={page.businessName} handle={page.handle} logoUrl={page.logoUrl} size="large" />
              <div className="grow">
                <b>{page.businessName}</b>
                <div className="muted small wrap">{page.websiteUrl ? displayHost(page.websiteUrl) : copy.link.noWebsite}</div>
              </div>
              <PayIcon name="link" className="xl" />
            </div>
            <p className="sub">{state}</p>
            {page.dofollowSource === "purchase" && dofollow ? (
              <p className="muted small" style={{ marginTop: 9 }}>
                {page.dofollowUntil ? format(copy.pro.paidUntil, { date: date(page.dofollowUntil) }) : copy.link.foreverBody}
              </p>
            ) : null}
            {membership?.provider === "stripe" && !membership.cancelAtPeriodEnd ? (
              <div style={{ marginTop: 12 }}>
                <CancelRenewalButton membershipId={membership.id} label={copy.pro.cancelRenewal} done={copy.pro.renewalCancelled} failed={copy.common.errors.generic} />
              </div>
            ) : null}
            <div className="divider" />
            <p className="link-boost-disclaimer">{copy.link.disclaimer}</p>
          </section>
          <section className="panel pad link-boost-panel">
            <div className="link-boost-profile row">
              <Avatar name={page.businessName} handle={page.handle} logoUrl={page.logoUrl} />
              <div className="grow">
                <b>{page.businessName}</b>
                <div className="muted small">{page.websiteUrl ? displayHost(page.websiteUrl) : copy.link.noWebsite}</div>
              </div>
              {dofollow ? <span className="chip green">{copy.link.active}</span> : <span className="chip neutral">{copy.menu.link}</span>}
            </div>
            <h3 className="link-boost-title">{copy.link.boostTitle}</h3>
            <p className="link-boost-intro">{copy.link.boostIntro}</p>
            {!page.websiteUrl ? (
              <div className="notice">
                <PayIcon name="globe" />
                <span>{copy.link.noWebsite}</span>
              </div>
            ) : page.dofollowSource === "plan" ? (
              <div className="notice">
                <PayIcon name="checkcircle" />
                <span>{copy.link.includedPlan}</span>
              </div>
            ) : (
              <>
                <div className="link-path free-link-path">
                  <h4>{copy.link.freeTitle}</h4>
                  <p>{copy.link.freeBody}</p>
                  <BadgeTiles light={badgeMarkup(origin, page.handle, "light")} dark={badgeMarkup(origin, page.handle, "dark")} hint={copy.link.copyHint} copied={copy.link.copied} />
                  <p className="small muted">
                    {page.badgeOk ? <PayIcon name="checkcircle" className="sm" /> : null} {copy.link.weekly}
                  </p>
                </div>
                <div className="or-separator">
                  <span>{copy.link.or}</span>
                </div>
                <div className="link-path paid-link-path">
                  <div className="row between">
                    <h4>{copy.link.paidTitle}</h4>
                    <span className="one-time-price">
                      {formatEuro(CLUB_PRODUCTS.dofollow_year.cents, locale)} <small className="muted">{copy.link.perYear}</small>
                    </span>
                  </div>
                  <p>{copy.link.paidBody}</p>
                  {page.dofollowSource === "purchase" && dofollow ? (
                    <div className="row green small">
                      <PayIcon name="checkcircle" /> {copy.link.active}
                    </div>
                  ) : (
                    <BuyButtons product="dofollow_year" profileId={page.id} methods={methods.dofollow_year} copy={copy.common} cardLabel={copy.link.activateYear} />
                  )}
                </div>
                <div className="link-path paid-link-path" style={{ marginTop: 12 }}>
                  <div className="row between">
                    <h4>{copy.link.foreverTitle}</h4>
                    <span className="one-time-price">{formatEuro(CLUB_PRODUCTS.dofollow_forever.cents, locale)}</span>
                  </div>
                  <p>{copy.link.foreverBody}</p>
                  {page.dofollowSource === "purchase" && dofollow && page.dofollowUntil === null ? (
                    <div className="row green small">
                      <PayIcon name="checkcircle" /> {copy.link.active}
                    </div>
                  ) : (
                    <BuyButtons product="dofollow_forever" profileId={page.id} methods={methods.dofollow_forever} copy={copy.common} cardLabel={copy.link.activateForever} primary={false} />
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}
    </PayFrame>
  );
}
