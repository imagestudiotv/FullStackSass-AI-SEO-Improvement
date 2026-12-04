import type { Metadata } from "next";
import Link from "next/link";

import { BuyButtons } from "@/components/network/pay/buy-buttons";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { InviteFriendsPanel } from "@/components/network/rewards-panel";
import { invitePath } from "@/lib/club/engage-config";
import { CLUB_PRODUCTS, CREDIT_PACKS, CREDITS_PATH, formatEuro, PRO_MONTHLY_CREDITS, PRO_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { proState } from "@/lib/club/pro";
import { grantProAllowance, promoBalance, promoHistory } from "@/lib/club/promo-credits";
import { referralCounts } from "@/lib/club/referrals";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY } from "@/lib/i18n/network";
import { siteUrl } from "@/lib/site-url";

import "@/components/network/engage.css";

/**
 * /network/credits - the design's "Credits & referrals": the promo-credit
 * wallet (lib/club/promo-credits.ts): the balance, the packs (5/10/25 at
 * EUR 1 each, hidden until their price ids exist), Network Pro's monthly
 * credits (granted here too when a Pro member arrives before the daily job)
 * and the history; then the engagement wave's invitations panel (each
 * validated referral adds promo credits to this wallet). Separate from the
 * app's credits (/credits).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Credits & referrals | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkCreditsPage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const methods = allPayMethods();
  const state = profile ? await proState(profile.id) : null;
  // This month's Pro credits, if the daily job has not granted them yet (idempotent).
  if (profile && state?.pro) await grantProAllowance(profile.id);
  const [balance, history, referrals] = profile
    ? await Promise.all([promoBalance(profile.id), promoHistory(profile.id), referralCounts(profile.id)])
    : [0, [], { validated: 0, pending: 0 }];
  return (
    <PayFrame
      context={context}
      search={search}
      path={CREDITS_PATH}
      title={copy.menu.credits}
      subtitle={copy.credits.subtitle}
      action={
        <Link className="btn primary" href={`${PROMOTE_PATH}?id=${profile?.id ?? ""}`}>
          <PayIcon name="rocket" /> {copy.credits.promote}
        </Link>
      }
    >
      {profile ? (
        <>
          <div className="section-head">
            <h3>{copy.credits.title}</h3>
          </div>
          <div className="cards2">
            <div className="panel statcard">
              <div className="stat-label">
                {copy.credits.balance}
                <PayIcon name="wallet" />
              </div>
              <div className="metric" data-testid="promo-balance">
                {formatNumber(balance, locale)}
              </div>
              <div className="stat-note">{copy.credits.separate}</div>
            </div>
            <div className="panel statcard">
              <div className="stat-label">
                {copy.pro.title}
                <PayIcon name="gift" />
              </div>
              {state?.pro ? (
                <p className="sub" style={{ marginTop: 9 }}>
                  {format(copy.credits.proAllowance, { count: PRO_MONTHLY_CREDITS })}
                </p>
              ) : (
                <Link className="btn soft full" style={{ marginTop: 9 }} href={`${PRO_PATH}?id=${profile.id}`}>
                  <PayIcon name="sparkle" /> {format(copy.credits.getPro, { count: PRO_MONTHLY_CREDITS })}
                </Link>
              )}
            </div>
          </div>
          <div className="section-head" style={{ marginTop: 20 }}>
            <h3>{copy.credits.packsTitle}</h3>
          </div>
          <div className="cards3">
            {CREDIT_PACKS.map((id) => (
              <div className={`panel pricecard ${id === "credits_10" ? "recommended" : ""}`} key={id}>
                <h2>{format(copy.credits.pack, { count: CLUB_PRODUCTS[id].credits ?? 0 })}</h2>
                <div className="price">{formatEuro(CLUB_PRODUCTS[id].cents, locale)}</div>
                <p className="muted small">{copy.credits.perCredit}</p>
                <BuyButtons product={id} profileId={profile.id} methods={methods[id]} copy={copy.common} cardLabel={copy.credits.buy} cardIcon="wallet" primary={id === "credits_10"} />
              </div>
            ))}
          </div>
          <div className="panel pad" style={{ marginTop: 18 }}>
            <div className="section-head">
              <h3>{copy.credits.history}</h3>
            </div>
            {history.length === 0 ? (
              <p className="muted small">{copy.credits.noHistory}</p>
            ) : (
              <div className="table-wrap">
                <table className="datatable">
                  <thead>
                    <tr>
                      <th>{copy.credits.date}</th>
                      <th>{copy.credits.description}</th>
                      <th>{copy.credits.amount}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((row) => (
                      <tr key={row.id}>
                        <td className="muted">{formatDate(row.createdAt, locale, { day: "numeric", month: "short", year: "numeric" })}</td>
                        <td>{copy.credits.kinds[row.kind as keyof typeof copy.credits.kinds] ?? row.reason ?? row.kind}</td>
                        <td className={row.amount > 0 ? "green strong" : "strong"}>{row.amount > 0 ? `+${row.amount}` : row.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div style={{ marginTop: 18 }}>
            <InviteFriendsPanel id="invite-friends" link={`${siteUrl()}${invitePath(profile.handle)}`} counts={referrals} copy={ENGAGE_COPY[locale]} />
          </div>
        </>
      ) : null}
    </PayFrame>
  );
}
