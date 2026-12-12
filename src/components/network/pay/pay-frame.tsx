import "server-only";

import Link from "next/link";
import type { ReactNode } from "react";

import { requireSession } from "@/lib/auth-guard";
import { defaultActing } from "@/lib/club/acting";
import { ownedProfiles, type OwnedProfile } from "@/lib/club/ownership";
import { isMissingClubSchema } from "@/lib/club/profiles";
import type { Locale } from "@/lib/i18n/config";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { NETWORK_COPY, NETWORK_PAY_COPY, type NetworkCopy, type NetworkPayCopy } from "@/lib/i18n/network";

import { PayIcon } from "./pay-icon";

import "../network.css";
import "../network-dec12.css";
import "./network-pay.css";

/**
 * The frame of the Network's paid pages (signed-in app pages, the dashboard
 * shell, like /network/messages): who is looking, which of their profiles
 * the page is about (?id=, else the first visible one), the "payment
 * received / cancelled" line after a checkout (?paid=), and the profile
 * switcher for a member with several websites.
 */

export type PaySearch = { id?: string; paid?: string; billing?: string; range?: string };

export type PayContext = {
  userId: string;
  locale: Locale;
  copy: NetworkPayCopy;
  net: NetworkCopy;
  owned: OwnedProfile[];
  profile: OwnedProfile | null;
};

export async function loadPayContext(search: PaySearch): Promise<PayContext> {
  const session = await requireSession();
  const userId = session.user.id;
  const locale = await resolveAppLocale(userId);
  let owned: OwnedProfile[] = [];
  try {
    owned = await ownedProfiles(userId);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const profile = owned.find((item) => item.id === search.id) ?? (await defaultActing(owned));
  return { userId, locale, copy: NETWORK_PAY_COPY[locale], net: NETWORK_COPY[locale], owned, profile };
}

/** The "?paid=" line a checkout comes back with. */
function PaidNotice({ paid, copy }: { paid?: string; copy: NetworkPayCopy["common"]["paid"] }) {
  if (paid !== "success" && paid !== "pending" && paid !== "cancelled" && paid !== "failed") return null;
  return (
    <div className="notice rgn-paid-notice" role="status">
      <PayIcon name={paid === "success" ? "checkcircle" : paid === "pending" ? "refresh" : "help"} />
      <span>{copy[paid]}</span>
    </div>
  );
}

export function PayFrame({
  context,
  search,
  path,
  title,
  subtitle,
  action,
  children,
}: {
  context: PayContext;
  search: PaySearch;
  /** This page's address, for the profile switcher. */
  path: string;
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { copy, net, owned, profile } = context;
  return (
    <div className="rgn rgn-in-app">
      <div className="rgn-app">
        <div className="page-head">
          <div>
            <div className="eyebrow">{net.network}</div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {profile ? action : null}
        </div>
        <PaidNotice paid={search.paid} copy={copy.common.paid} />
        {owned.length > 1 ? (
          <div className="rgn-filters rgn-profile-picker" aria-label={copy.common.chooseProfile}>
            {owned.map((item) => (
              <Link key={item.id} className={`btn sm ${item.id === profile?.id ? "soft" : ""}`} href={`${path}?id=${item.id}`}>
                {item.businessName}
              </Link>
            ))}
          </div>
        ) : null}
        {profile ? (
          children
        ) : (
          <div className="panel empty">
            <PayIcon name="user" />
            <h3>{net.edit.noProfileTitle}</h3>
            <p>{copy.common.noProfile}</p>
            <Link className="btn primary" href="/websites/new">
              <PayIcon name="plus" /> {copy.common.addWebsite}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
