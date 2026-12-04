import type { Metadata } from "next";
import Link from "next/link";

import { BuyButtons } from "@/components/network/pay/buy-buttons";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon } from "@/components/network/pay/pay-icon";
import { ShowcaseEditor } from "@/components/network/pay/showcase-editor";
import { profilePath } from "@/lib/club/links";
import { CLUB_PRODUCTS, formatEuro, PRO_PATH, SHOWCASE_ITEMS, SHOWCASE_PATH } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { proState } from "@/lib/club/pro";
import { showcaseUnlocked } from "@/lib/club/purchases";
import { listShowcase } from "@/lib/club/showcase";

/**
 * /network/showcase - the Pro showcase (the design's showcaseCheckout and
 * productModal): for a Pro profile, the one-time EUR 4.99 unlock, then
 * three product/service placements shown on the public profile while Pro.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Showcase | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkShowcasePage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const methods = allPayMethods();
  const [state, unlocked, items] = profile ? await Promise.all([proState(profile.id), showcaseUnlocked(profile.id), listShowcase(profile.id)]) : [null, false, []];
  const slots = Array.from({ length: SHOWCASE_ITEMS }, (_, index) => {
    const item = items.find((row) => row.position === index + 1);
    return item ? { title: item.title, description: item.description ?? "", url: item.url ?? "", imageUrl: item.imageUrl ?? "" } : null;
  });
  return (
    <PayFrame
      context={context}
      search={search}
      path={SHOWCASE_PATH}
      title={copy.showcase.title}
      subtitle={copy.showcase.subtitle}
      action={
        profile ? (
          <Link className="btn" href={profilePath(locale, profile.handle)}>
            <PayIcon name="external" /> {copy.link.viewProfile}
          </Link>
        ) : null
      }
    >
      {profile && state ? (
        !state.pro ? (
          <div className="panel empty">
            <PayIcon name="sparkle" />
            <p>{copy.showcase.needsPro}</p>
            <Link className="btn primary" href={`${PRO_PATH}?id=${profile.id}`}>
              <PayIcon name="sparkle" /> {copy.pro.upgrade}
            </Link>
          </div>
        ) : !unlocked ? (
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
        ) : (
          <ShowcaseEditor profileId={profile.id} items={slots} copy={copy.showcase} generic={copy.common.errors.generic} />
        )
      ) : null}
    </PayFrame>
  );
}
