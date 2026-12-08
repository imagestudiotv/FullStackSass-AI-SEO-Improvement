import { getGrowthClubPayAdmin } from "@/lib/admin/growth-club-pay";
import { formatEuro, type RequestStatus } from "@/lib/club/pay-config";
import { allPayMethods } from "@/lib/club/pay-prices";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { formatDate } from "@/lib/i18n/format";

import { AdminSection } from "../_ui/page";
import { CancelPromotionButton, GrantCreditsForm, RequestStatusControl } from "./pay-controls";

const when = (value: Date | null) => (value ? formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "-");
const money = (row: { provider: string; amountCents: number; creditsPaid: number }) =>
  row.provider === "credits" ? `${row.creditsPaid} credits` : row.provider === "reward" ? "free reward" : formatEuro(row.amountCents, "en");

/**
 * Admin -> Growth Club, the paid side (docs/network.md "Monetisation"):
 * which products can be sold now (price ids set), sponsored requests to
 * handle, Pro and dofollow memberships, running promotions, purchases and
 * promo-credit grants. Before migration 0110 it says so and shows nothing.
 */
export async function PaySections() {
  let data: Awaited<ReturnType<typeof getGrowthClubPayAdmin>>;
  try {
    data = await getGrowthClubPayAdmin();
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return (
      <AdminSection title="Network payments" description="Migration 0110 (network monetisation) is not applied yet.">
        <p className="text-sm text-muted-foreground">Nothing to show.</p>
      </AdminSection>
    );
  }
  const methods = allPayMethods();
  const onSale = Object.entries(methods).filter(([, m]) => m.card || m.paypal).map(([id]) => id);
  return (
    <>
      <AdminSection
        title="Network payments"
        description={`${data.totals.paid} paid purchases (${formatEuro(data.totals.revenueCents, "en")} by card/PayPal), ${data.totals.pending} started and not paid. On sale now: ${onSale.length ? onSale.join(", ") : "nothing (no Stripe price ids set - see docs/network.md, Owner setup)"}.`}
      >
        <p className="text-sm text-muted-foreground">The force-nofollow switch above also turns purchased dofollow links to nofollow.</p>
      </AdminSection>
      <AdminSection id="requests" title="Sponsored article and newsletter requests" description="Paid requests, handled by hand: write the article or the newsletter feature, then mark it done.">
        {data.requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No paid requests.</p>
        ) : (
          <ul className="divide-y">
            {data.requests.map((row) => (
              <li key={row.id} className="space-y-2 py-3">
                <p className="text-sm font-medium">
                  {row.product === "sponsored_article" ? "Sponsored article" : "Newsletter Spotlight"} · {row.businessName ?? "deleted profile"} {row.handle ? <span className="text-muted-foreground">@{row.handle}</span> : null} · {money(row)} · paid {when(row.paidAt)}
                </p>
                {row.details?.request ? (
                  <p className="text-sm whitespace-pre-line text-muted-foreground">
                    {row.details.request.email} · {row.details.request.website}
                    {"\n"}
                    {row.details.request.message}
                  </p>
                ) : null}
                <RequestStatusControl purchaseId={row.id} status={(row.requestStatus ?? "new") as RequestStatus} note={row.adminNote ?? ""} />
                {row.handledBy ? <p className="text-xs text-muted-foreground">Last changed by {row.handledBy} on {when(row.handledAt)}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Pro and dofollow members" description="Business Pro (Network Pro) and the EUR 4.99/year dofollow, by card (renews) or PayPal (one period, no renewal). Pro included with Grow/Scale is not listed here.">
        {data.memberships.length === 0 ? (
          <p className="text-sm text-muted-foreground">No memberships yet.</p>
        ) : (
          <ul className="divide-y">
            {data.memberships.map((row) => (
              <li key={row.id} className="py-2 text-sm">
                <span className="font-medium">{row.businessName}</span> <span className="text-muted-foreground">@{row.handle}</span> · {row.product === "pro" ? "Business Pro" : "Dofollow"} ({row.interval}, {row.provider}) · {row.status}
                {row.cancelAtPeriodEnd ? ", ends" : ""} · until {when(row.currentPeriodEnd)}
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Running promotions" description="Sponsored and featured places in Explore and the feed. They end by themselves.">
        {data.promotions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No promotions running.</p>
        ) : (
          <ul className="divide-y">
            {data.promotions.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{row.businessName}</span> <span className="text-muted-foreground">@{row.handle}</span> · {row.kind.replace(/_/g, " ")} ({row.label}) · {when(row.startsAt)} to {when(row.endsAt)}
                </span>
                <CancelPromotionButton promotionId={row.id} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Purchases" description="The latest 100 Network purchases, every way of paying.">
        {data.purchases.length === 0 ? (
          <p className="text-sm text-muted-foreground">No purchases yet.</p>
        ) : (
          <ul className="divide-y">
            {data.purchases.map((row) => (
              <li key={row.id} className="py-2 text-sm">
                {when(row.createdAt)} · <span className="font-medium">{row.businessName ?? "deleted profile"}</span> · {row.product.replace(/_/g, " ")} · {row.provider} · {money(row)} · {row.status}
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Promo-credit grants" description="Packs, Pro's monthly credits, rewards and grants by hand (the latest 50).">
        <div className="mb-3">
          <GrantCreditsForm />
        </div>
        {data.grants.length === 0 ? (
          <p className="text-sm text-muted-foreground">No grants yet.</p>
        ) : (
          <ul className="divide-y">
            {data.grants.map((row) => (
              <li key={row.id} className="py-2 text-sm">
                {when(row.createdAt)} · <span className="font-medium">{row.businessName}</span> <span className="text-muted-foreground">@{row.handle}</span> · +{row.amount} · {row.kind.replace(/_/g, " ")}
                {row.reason ? ` · ${row.reason}` : ""}
                {row.createdBy ? ` · by ${row.createdBy}` : ""}
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </>
  );
}
