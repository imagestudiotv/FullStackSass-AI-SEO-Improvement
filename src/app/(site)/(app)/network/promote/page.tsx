import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";

import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon, type PayIconName } from "@/components/network/pay/pay-icon";
import { PromoteOffers, type OfferView } from "@/components/network/pay/promote-offers";
import { listFeed } from "@/lib/club/feed";
import { feedPath } from "@/lib/club/links";
import { ANALYTICS_PATH, CLUB_PRODUCTS, CREDITS_PATH, creditsPrice, formatEuro, PROMOTE_OFFERS, PROMOTE_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { promoBalance } from "@/lib/club/promo-credits";
import { promotionLive } from "@/lib/club/promotion-rules";
import { profilePromotions } from "@/lib/club/promotions";
import { getProfileByHandle } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { format, formatDate } from "@/lib/i18n/format";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * /network/promote - paid promotions (the design's promotePage and its
 * `offers`): Quick Boost, Featured Profile, Visibility Plus, Promote a Post
 * (by card, PayPal or promo credits; labelled sponsored places,
 * lib/club/promotions.ts), and the two editorial requests (sponsored
 * article, newsletter spotlight: paid, then emailed to the administrators).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Promote | RepGet Network" };

const STYLES = ["instant", "featured", "extended", "content", "editorial", "newsletter"];
const ICONS: PayIconName[] = ["bolt", "rocket", "target", "message", "megaphone", "mail"];

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkPromotePage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile, userId } = context;
  const methods = allPayMethods();
  const [balance, posts, campaigns, page, [account]] = profile
    ? await Promise.all([
        promoBalance(profile.id),
        listFeed({ sort: "latest", limit: 20, profileId: profile.id }),
        profilePromotions(profile.id),
        getProfileByHandle(profile.handle),
        db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1),
      ])
    : [0, [], [], null, []];
  const offers: OfferView[] = PROMOTE_OFFERS.map((id, index) => ({
    id,
    icon: ICONS[index],
    style: STYLES[index],
    price: formatEuro(CLUB_PRODUCTS[id].cents, locale),
    credits: creditsPrice(id),
    creditsAllowed: Boolean(CLUB_PRODUCTS[id].payableWithCredits),
    methods: methods[id],
    suggested: id === "featured_profile",
    needsPost: CLUB_PRODUCTS[id].target === "post",
    request: CLUB_PRODUCTS[id].kind === "request",
  }));
  const now = new Date();
  const date = (value: Date) => formatDate(value, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <PayFrame
      context={context}
      search={search}
      path={PROMOTE_PATH}
      title={copy.promote.title}
      subtitle={copy.promote.subtitle}
      action={
        <Link className="btn" href={`${CREDITS_PATH}?id=${profile?.id ?? ""}`}>
          <PayIcon name="wallet" /> {format(copy.promote.credits, { count: balance })}
        </Link>
      }
    >
      {profile ? (
        <>
          <div className="growth-promote-hero">
            <div className="growth-hero-copy">
              <span className="growth-kicker">{copy.promote.kicker}</span>
              <h2>{copy.promote.heading}</h2>
              <p>{copy.promote.body}</p>
              <Link className="btn growth-hero-button" href={`${ANALYTICS_PATH}?id=${profile.id}`}>
                <PayIcon name="chart" /> {copy.promote.performance}
              </Link>
            </div>
            <div className="growth-hero-art" aria-hidden="true">
              <span className="growth-orbit one" />
              <span className="growth-orbit two" />
              <span className="growth-orbit three" />
              <span className="growth-art-icon">
                <PayIcon name="rocket" />
              </span>
              <i />
              <i />
              <i />
            </div>
          </div>
          <PromoteOffers
            offers={offers}
            profileId={profile.id}
            profileName={profile.businessName}
            balance={balance}
            posts={posts.map((post) => ({ id: post.id, excerpt: post.body.replace(/\s+/g, " ").slice(0, 80) }))}
            createPostHref={feedPath(locale, { compose: 1 })}
            createFirst={GROWTH_COPY[locale].promote}
            copy={copy.promote}
            common={copy.common}
            defaultEmail={account?.email ?? ""}
            defaultWebsite={page?.websiteUrl ?? ""}
          />
          <div className="panel pad" style={{ marginTop: 15 }}>
            <div className="section-head">
              <h3>{copy.promote.campaigns}</h3>
            </div>
            {campaigns.length === 0 ? (
              <p className="muted small">{copy.promote.noCampaigns}</p>
            ) : (
              <div className="table-wrap">
                <table className="datatable">
                  <tbody>
                    {campaigns.map((campaign) => {
                      const live = promotionLive(campaign, now);
                      const status = campaign.cancelledAt
                        ? copy.promote.cancelledCampaign
                        : live
                          ? copy.promote.running
                          : campaign.startsAt > now
                            ? copy.promote.scheduled
                            : copy.promote.ended;
                      const words = copy.promote.offers[campaign.kind as keyof typeof copy.promote.offers];
                      return (
                        <tr key={campaign.id}>
                          <td className="strong">{words?.title ?? campaign.kind}</td>
                          <td>
                            <span className={`chip ${live ? "green" : "neutral"}`}>{status}</span>
                          </td>
                          <td className="muted">
                            {campaign.startsAt > now ? format(copy.promote.starts, { date: date(campaign.startsAt) }) : format(copy.promote.until, { date: date(campaign.endsAt) })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="notice" style={{ marginTop: 15 }}>
            <PayIcon name="shield" />
            <span>{copy.promote.notice}</span>
          </div>
        </>
      ) : null}
    </PayFrame>
  );
}
