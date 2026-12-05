import "server-only";

import Link from "next/link";

import { badgeMarkup } from "@/lib/club/badge-markup";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { displayHost } from "@/lib/club/handles";
import { EDIT_PROFILE_PATH, isDofollow } from "@/lib/club/links";
import { CLUB_PRODUCTS, formatEuro } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import type { ClubProfilePage } from "@/lib/club/profiles";
import type { Locale } from "@/lib/i18n/config";
import { ENGAGE_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";
import { siteUrl } from "@/lib/site-url";

import { Avatar } from "../avatar";
import { BadgeTiles } from "./badge-tiles";
import { BuyButtons } from "./buy-buttons";
import { PayIcon } from "./pay-icon";

import "./network-pay.css";

/**
 * The design's linkBoostContents with Daniel's offer, shared by /network/link,
 * the right panel of /network/verify and its "Website link spotlight"
 * dialog: the profile row with its state chip, "Turn on the dofollow link",
 * the free path (the light and dark RepGet badge, click to copy, then
 * "Check badge"), OR, and the paid paths (EUR 4.99 a year, EUR 24.99
 * forever). A paid plan already has it; the admin switch (force nofollow)
 * overrides every source. The page passes the profile it already read.
 */
export async function LinkBoostContents({ page, locale }: { page: ClubProfilePage; locale: Locale }) {
  const copy = NETWORK_PAY_COPY[locale];
  const verify = ENGAGE_COPY[locale].verify;
  const g = GROWTH_COPY[locale].verify;
  const forced = await forceNofollowEnabled();
  const methods = allPayMethods();
  const dofollow = isDofollow({ source: page.dofollowSource, until: page.dofollowUntil }, forced);
  const origin = siteUrl();
  return (
    <>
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
        <>
          <div className="notice">
            <PayIcon name="globe" />
            <span>{copy.link.noWebsite}</span>
          </div>
          <Link className="btn primary full" href={EDIT_PROFILE_PATH}>
            <PayIcon name="link" /> {g.connectWebsite}
          </Link>
        </>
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
            <BadgeTiles
              light={badgeMarkup(origin, page.handle, "light")}
              dark={badgeMarkup(origin, page.handle, "dark")}
              hint={copy.link.copyHint}
              copied={copy.link.copied}
              check={
                page.dofollowSource === "badge" && dofollow
                  ? undefined
                  : { profileId: page.id, copy: { label: verify.checkBadge, found: verify.badgeOk, missing: verify.badgeMissing, copyFirst: g.copyFirst, errors: verify.errors, generic: copy.common.errors.generic } }
              }
            />
            <p className="small muted">
              {page.badgeOk ? <PayIcon name="checkcircle" className="sm" /> : null} {page.dofollowSource === "badge" && dofollow ? verify.badgeOk : copy.link.weekly}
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
      <p className="link-boost-disclaimer">{copy.link.disclaimer}</p>
    </>
  );
}
