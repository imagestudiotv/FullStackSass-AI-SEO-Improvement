import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { BuyButtons } from "@/components/network/pay/buy-buttons";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { profilePath } from "@/lib/club/links";
import { CLUB_PRODUCTS, formatEuro, SHOWCASE_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { showcaseActive } from "@/lib/club/showcase";

/**
 * /network/showcase - the products & services showcase (the design's
 * showcaseCheckout): the one-time EUR 4.99 unlock for any plan (the design
 * does not gate it on Pro). Once unlocked, the cards are edited on the
 * profile itself (its Products & services tab), where this page sends the
 * member.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Showcase | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkShowcasePage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const methods = allPayMethods();
  const unlocked = profile ? await showcaseActive(profile.id) : false;
  if (profile && unlocked) redirect(`${profilePath(locale, profile.handle)}?tab=services`);
  return (
    <PayFrame
      context={context}
      search={search}
      path={SHOWCASE_PATH}
      title={copy.showcase.title}
      subtitle={copy.showcase.subtitle}
      action={
        profile ? (
          <Link className="btn" href={`${profilePath(locale, profile.handle)}?tab=services`}>
            <PayIcon name="external" /> {copy.link.viewProfile}
          </Link>
        ) : null
      }
    >
      {profile ? (
        <div className="cards2">
          <div className="showcase-purchase-hero">
            <div className="eyebrow">{copy.showcase.eyebrow}</div>
            <h2>{copy.showcase.heading}</h2>
            <p>{copy.showcase.body}</p>
            <div className="showcase-price">
              <b>{formatEuro(CLUB_PRODUCTS.showcase.cents, locale)}</b>
              <span>{copy.showcase.oneTime}</span>
            </div>
          </div>
          <div className="panel pad stack">
            <div className="showcase-purchase-features">
              {copy.showcase.features.map((text) => (
                <div key={text}>
                  <PayIcon name="checkcircle" /> {text}
                </div>
              ))}
            </div>
            <BuyButtons product="showcase" profileId={profile.id} methods={methods.showcase} copy={copy.common} cardLabel={copy.showcase.unlock} cardIcon="sparkle" />
          </div>
        </div>
      ) : null}
    </PayFrame>
  );
}
