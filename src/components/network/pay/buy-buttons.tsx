"use client";

import { useState, useTransition } from "react";

import { startClubCheckoutAction } from "@/lib/club/pay-actions";
import type { ClubProductId } from "@/lib/club/pay-config";
import type { PayMethods } from "@/lib/club/pay-prices";
import { format } from "@/lib/i18n/format";
import type { NetworkPayCopy } from "@/lib/i18n/network-pay";

import { PayIcon, type PayIconName } from "./pay-icon";

/**
 * A product's buy buttons: card and/or PayPal, each only when that way of
 * paying is configured for this product (lib/club/pay-prices.ts). With
 * neither, no button at all - "Coming soon" - so nothing can be started
 * that the owner has not set up. The browser sends only which product and
 * profile; the server prices it and the webhook grants it.
 */
export function BuyButtons({
  product,
  profileId,
  methods,
  copy,
  cardLabel,
  cardIcon = "credit",
  primary = true,
}: {
  product: ClubProductId;
  profileId: string;
  methods: PayMethods;
  copy: NetworkPayCopy["common"];
  /** The card button's words (the design's CTA, e.g. "Upgrade to Pro"). */
  cardLabel?: string;
  cardIcon?: PayIconName;
  primary?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!methods.card && !methods.paypal) {
    return (
      <div className="pay-methods" data-testid="pay-soon">
        <button type="button" className="btn full" disabled>
          {copy.comingSoon}
        </button>
        <span className="pay-soon">{copy.comingSoonBody}</span>
      </div>
    );
  }
  const go = (method: "card" | "paypal") =>
    start(async () => {
      setError(null);
      const result = await startClubCheckoutAction({ product, profileId, method });
      if (result.ok) window.location.assign(result.url);
      else setError(format(copy.errors[result.error] ?? copy.errors.generic, { price: "", balance: "" }));
    });
  return (
    <div className="pay-methods">
      {methods.card ? (
        <button type="button" className={`btn ${primary ? "primary" : ""} full`} disabled={pending} onClick={() => go("card")} data-pay="card">
          <PayIcon name={cardIcon} />
          {pending ? copy.working : (cardLabel ?? copy.payCard)}
        </button>
      ) : null}
      {methods.paypal ? (
        <button type="button" className="btn full" disabled={pending} onClick={() => go("paypal")} data-pay="paypal">
          {copy.payPayPal}
        </button>
      ) : null}
      {error ? (
        <p className="rgn-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
