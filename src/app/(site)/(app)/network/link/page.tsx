import type { Metadata } from "next";
import Link from "next/link";

import { Avatar } from "@/components/network/avatar";
import { CancelRenewalButton } from "@/components/network/pay/cancel-renewal";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { LinkBoostContents } from "@/components/network/pay/link-boost-panel";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { displayHost } from "@/lib/club/handles";
import { isDofollow, profilePath } from "@/lib/club/links";
import { currentMembership } from "@/lib/club/memberships";
import { LINK_BOOST_PATH } from "@/lib/club/pay-config";
import { getProfileByHandle } from "@/lib/club/profiles";
import { format, formatDate } from "@/lib/i18n/format";

/**
 * /network/link - the website-link upgrade (the design's verifyPage link
 * panel and linkBoostContents, with Daniel's offer): dofollow free with the
 * RepGet badge on the member's site (checked weekly), or EUR 4.99 a year /
 * EUR 24.99 forever without it (the right panel, shared with /network/verify:
 * pay/link-boost-panel.tsx, with "Check badge"). A paid plan already has
 * it; the admin switch (force nofollow) overrides every source.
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
  const dofollow = page ? isDofollow({ source: page.dofollowSource, until: page.dofollowUntil }, forced) : false;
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
          </section>
          <section className="panel pad link-boost-panel">
            <LinkBoostContents page={page} locale={locale} />
          </section>
        </div>
      ) : null}
    </PayFrame>
  );
}
