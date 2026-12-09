import type { Metadata } from "next";
import Link from "next/link";

import { BuyButtons } from "@/components/network/pay/buy-buttons";
import { SwitchToFreeButton } from "@/components/network/pay/cancel-renewal";
import { ContactsForm } from "@/components/network/pay/contacts-form";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { profilePath } from "@/lib/club/links";
import { currentMembership } from "@/lib/club/memberships";
import { ANALYTICS_PATH, CLUB_PRODUCTS, formatEuro, PRO_PATH, proBillingHref, PROMOTE_PATH, SHOWCASE_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { proState } from "@/lib/club/pro";
import { daysLeft } from "@/lib/club/pro-rules";
import { getContacts } from "@/lib/club/showcase";
import { format, formatDate } from "@/lib/i18n/format";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * /network/pro - Network Pro (the design's proPage): Free and Pro side by
 * side with the monthly / yearly toggle (EUR 9 / EUR 79, "save 27%"), the
 * buy buttons (hidden until the price ids exist - pay-prices.ts), and for a
 * Pro profile its source (plan, membership, a free reward: "Reward access"
 * and the days left), renewal, the Free card's "Switch to Free" (confirm,
 * then the card renewal is cancelled), and the Pro tools (contact options,
 * showcase, analytics).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Business Pro | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkProPage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const annual = search.billing === "annual";
  const product = annual ? "pro_year" : "pro_month";
  const state = profile ? await proState(profile.id) : null;
  const membership = profile && state?.source === "membership" ? await currentMembership(profile.id, "pro") : null;
  const contacts = profile && state?.pro ? await getContacts(profile.id) : null;
  const methods = allPayMethods();
  const g = GROWTH_COPY[locale].pro;
  // A free engagement reward (5 validated referrals -> 7 days): "Reward access", no payment, no renewal.
  const reward = membership?.provider === "reward" ? membership : null;
  const rewardDays = daysLeft(reward?.currentPeriodEnd ?? null);
  const renewing = membership?.provider === "stripe" && !membership.cancelAtPeriodEnd ? membership : null;
  const date = (value: Date) => formatDate(value, locale, { day: "numeric", month: "long", year: "numeric" });
  const billingHref = (value: "monthly" | "annual") => `${PRO_PATH}?${new URLSearchParams({ ...(profile ? { id: profile.id } : {}), ...(value === "annual" ? { billing: "annual" } : {}) })}`;
  return (
    <PayFrame
      context={context}
      search={search}
      path={PRO_PATH}
      title={copy.pro.title}
      subtitle={copy.pro.subtitle}
      action={
        <Link className="btn" href={`${PROMOTE_PATH}?id=${profile?.id ?? ""}`}>
          <PayIcon name="rocket" /> {copy.pro.promotions}
        </Link>
      }
    >
      {profile && state ? (
        <>
          <div className="section-banner highlight">
            <div className="feature-icon">
              <PayIcon name="sparkle" />
            </div>
            <div className="grow">
              <div className="eyebrow">{copy.pro.eyebrow}</div>
              <h2>{copy.pro.heading}</h2>
              <p>{copy.pro.body}</p>
            </div>
          </div>
          <div className="row" style={{ justifyContent: "center", margin: "15px 0 19px" }}>
            <div className="pills">
              <Link className={`pill ${annual ? "" : "active"}`} href={billingHref("monthly")}>
                {copy.pro.monthly}
              </Link>
              <Link className={`pill ${annual ? "active" : ""}`} href={billingHref("annual")}>
                {copy.pro.yearly}
              </Link>
            </div>
          </div>
          <div className="cards2">
            <div className="panel pricecard">
              <div className="row between">
                <h2>{copy.pro.freeTitle}</h2>
                {state.pro ? null : <span className="chip green">{copy.pro.currentPlan}</span>}
              </div>
              <p className="muted small">{copy.pro.freeBody}</p>
              <div className="price">
                {formatEuro(0, locale)} <span>/ {copy.pro.forever}</span>
              </div>
              <div className="divider" style={{ margin: "4px 0" }} />
              <div>
                {copy.pro.freeFeatures.map((text) => (
                  <div className="feature" key={text}>
                    <PayIcon name="check" />
                    {text}
                  </div>
                ))}
              </div>
              {renewing ? (
                <SwitchToFreeButton
                  membershipId={renewing.id}
                  copy={{ label: g.switchFree, title: g.switchTitle, body: g.switchBody, cancel: copy.common.cancel, close: copy.common.close, done: g.switched, failed: copy.common.errors.generic }}
                />
              ) : (
                <Link className="btn full" href={profilePath(locale, profile.handle)}>
                  {copy.pro.yourFreeProfile}
                </Link>
              )}
            </div>
            <div className="panel pricecard recommended">
              <div className="row between">
                <h2>{copy.pro.title}</h2>
                <span className="chip purple">{reward ? g.rewardAccess : state.pro ? copy.pro.currentPlan : copy.pro.forBusinesses}</span>
              </div>
              <p className="muted small">{reward ? format(g.rewardEnds, { count: rewardDays }) : copy.pro.proBody}</p>
              <div className="price">
                {formatEuro(CLUB_PRODUCTS[product].cents, locale)} <span>/ {annual ? copy.pro.perYear : copy.pro.perMonth}</span>
              </div>
              <div className="divider" style={{ margin: "4px 0" }} />
              <div>
                {copy.pro.proFeatures.map((text) => (
                  <div className="feature" key={text}>
                    <PayIcon name="check" />
                    {text}
                  </div>
                ))}
              </div>
              {state.pro ? (
                <div className="stack">
                  {reward ? null : (
                    <p className="small green">
                      {state.source === "plan"
                        ? copy.pro.includedPlan
                        : state.source === "team"
                          ? copy.pro.includedTeam
                          : membership?.provider === "paypal" && membership.currentPeriodEnd
                            ? format(copy.pro.paidUntil, { date: date(membership.currentPeriodEnd) })
                            : membership?.currentPeriodEnd
                              ? format(membership.cancelAtPeriodEnd ? copy.pro.ends : copy.pro.renews, { date: date(membership.currentPeriodEnd) })
                              : copy.pro.currentPlan}
                    </p>
                  )}
                  <Link className="btn primary full" href={`${ANALYTICS_PATH}?id=${profile.id}`}>
                    {copy.pro.yourAnalytics}
                  </Link>
                </div>
              ) : (
                <>
                  <BuyButtons product={product} profileId={profile.id} methods={methods[product]} copy={copy.common} cardLabel={copy.pro.upgrade} cardIcon="sparkle" />
                  {methods[product].paypal ? <span className="pay-soon">{copy.pro.paypalNote}</span> : null}
                </>
              )}
            </div>
          </div>
          {state.pro && state.source !== "team" ? (
            <div className="panel pad" style={{ marginTop: 18 }}>
              <div className="section-head">
                <h3>{copy.pro.toolsTitle}</h3>
                <div className="row flexwrap">
                  <Link className="btn sm" href={`${SHOWCASE_PATH}?id=${profile.id}`}>
                    <PayIcon name="sparkle" /> {copy.pro.showcaseLink}
                  </Link>
                  <Link className="btn sm" href={`${ANALYTICS_PATH}?id=${profile.id}`}>
                    <PayIcon name="chart" /> {copy.pro.yourAnalytics}
                  </Link>
                </div>
              </div>
              <h3 style={{ marginBottom: 8 }}>{copy.pro.contactTitle}</h3>
              <ContactsForm
                profileId={profile.id}
                initial={{ email: contacts?.email ?? "", phone: contacts?.phone ?? "", contactUrl: contacts?.contactUrl ?? "", bookingUrl: contacts?.bookingUrl ?? "" }}
                copy={copy.pro}
                generic={copy.common.errors.generic}
              />
            </div>
          ) : null}
          <div className="panel pad" style={{ marginTop: 18 }}>
            <div className="row between flexwrap">
              <div>
                <h3>{copy.pro.growthTitle}</h3>
                <p className="muted small" style={{ marginTop: 4 }}>
                  {copy.pro.growthBody}
                </p>
              </div>
              {/* Daniel, 2026-12-08: to Billing, where a member takes a paid plan (for this profile's website when it has one). */}
              <Link className="btn" href={proBillingHref(profile.websiteId)}>
                {copy.pro.growthCta} <PayIcon name="external" className="sm" />
              </Link>
            </div>
          </div>
          <div className="notice" style={{ marginTop: 15 }}>
            <PayIcon name="help" />
            <span>{copy.pro.notice}</span>
          </div>
        </>
      ) : null}
    </PayFrame>
  );
}
