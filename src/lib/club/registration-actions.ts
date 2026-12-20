"use server";

import { getSession } from "@/lib/auth-guard";
import { pointsEnabled } from "@/lib/points/switch";

import { startClubCheckoutAction } from "./pay-actions";
import type { ClubProductId } from "./pay-config";
import { ensureClubProfileForWebsite } from "./profiles";
import { registerNetworkWebsite } from "./registration";

/**
 * The Network's plan step (components/network/join-step.tsx): Free goes on to
 * the profile review; Business Pro opens the Network's own checkout
 * (pay-actions.ts), which refuses while its price is not set up. The website
 * must be the caller's; choosing Pro gives nothing until it is paid.
 */
export type JoinResult = { ok: true; url: string } | { ok: false; error: "signin" | "not_found" | "unavailable" | "generic" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function joinNetworkAction(input: { websiteId: string; choice: "free" | "pro"; yearly?: boolean; method?: "card" | "paypal" }): Promise<JoinResult> {
  const userId = (await getSession())?.user?.id;
  if (!userId) return { ok: false, error: "signin" };
  const websiteId = String(input?.websiteId ?? "");
  if (!UUID.test(websiteId) || !(await pointsEnabled())) return { ok: false, error: "not_found" };
  const pro = input.choice === "pro";
  try {
    if (!(await registerNetworkWebsite({ userId, websiteId, choice: pro ? "pro" : "free" }))) return { ok: false, error: "not_found" };
    const review = `/onboarding/profile?site=${encodeURIComponent(websiteId)}`;
    if (!pro) return { ok: true, url: review };
    const profile = await ensureClubProfileForWebsite(websiteId, "onboarding");
    if (!profile) return { ok: false, error: "generic" };
    const product: ClubProductId = input.yearly === true ? "pro_year" : "pro_month";
    const checkout = await startClubCheckoutAction({ product, profileId: profile.id, method: input.method === "paypal" ? "paypal" : "card", joining: true });
    if (checkout.ok) return { ok: true, url: checkout.url };
    // Already Pro (a second tab finished paying): nothing left to buy.
    if (checkout.error === "already_pro") return { ok: true, url: review };
    return { ok: false, error: checkout.error === "unavailable" ? "unavailable" : "generic" };
  } catch (error) {
    console.error("[club] joining the Network failed", error);
    return { ok: false, error: "generic" };
  }
}
