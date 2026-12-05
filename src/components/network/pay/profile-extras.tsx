import "server-only";

import { headers } from "next/headers";
import Link from "next/link";

import { LINK_BOOST_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import { proState } from "@/lib/club/pro";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { showcaseUnlocked } from "@/lib/club/purchases";
import { getContacts, listShowcase, type Contacts, type ShowcaseItem } from "@/lib/club/showcase";
import { isBotAgent, recordProfileView } from "@/lib/club/stats";
import { viewSource } from "@/lib/club/stats-rules";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

import { PayIcon } from "./pay-icon";

import "./network-pay.css";

/**
 * The paid side's part of a public profile (/@handle; docs/network.md):
 *  - counts the view for the analytics page (not the owner's, not bots),
 *    in its discovery source (the Referer: Explore, the feed, a search
 *    engine, or direct / shared - lib/club/stats-rules.ts viewSource);
 *  - Pro: the additional contact options and the three-item showcase
 *    (links out marked rel="sponsored", as the design says);
 *  - the owner only: the mini link boost ("Turn on the dofollow link - free
 *    with the badge, or 4,99 EUR without the badge") while the link is
 *    nofollow, and Promote.
 */
export async function ProfileExtras({
  profileId,
  businessName,
  locale,
  owner,
  dofollow,
  forced,
}: {
  profileId: string;
  businessName: string;
  locale: Locale;
  owner: boolean;
  dofollow: boolean;
  forced: boolean;
}) {
  const copy = NETWORK_PAY_COPY[locale];
  let pro = false;
  let contacts: Contacts | null = null;
  let items: ShowcaseItem[] = [];
  try {
    const request = await headers();
    if (!owner && !isBotAgent(request.get("user-agent"))) {
      await recordProfileView(profileId, undefined, undefined, viewSource(request.get("referer"), request.get("x-forwarded-host") ?? request.get("host")));
    }
    pro = (await proState(profileId)).pro;
    if (pro) {
      const [found, unlocked] = await Promise.all([getContacts(profileId), showcaseUnlocked(profileId)]);
      contacts = found;
      items = unlocked ? await listShowcase(profileId) : [];
    }
  } catch (error) {
    // Before migration 0110 the profile still renders, without these.
    if (!isMissingClubSchema(error)) throw error;
  }
  const lines = contacts
    ? [
        contacts.email ? { href: `mailto:${contacts.email}`, icon: "mail" as const, text: contacts.email, label: copy.profile.email } : null,
        contacts.phone ? { href: `tel:${contacts.phone.replace(/[^+0-9]/g, "")}`, icon: "message" as const, text: contacts.phone, label: copy.profile.phone } : null,
        contacts.contactUrl ? { href: contacts.contactUrl, icon: "globe" as const, text: copy.profile.contactPage, label: copy.profile.contactPage } : null,
        contacts.bookingUrl ? { href: contacts.bookingUrl, icon: "calendar" as const, text: copy.profile.booking, label: copy.profile.booking } : null,
      ].filter((line): line is NonNullable<typeof line> => line !== null)
    : [];
  return (
    <>
      {owner && !dofollow && !forced ? (
        <div className="panel pad link-boost-mini">
          <div className="row between flexwrap">
            <div>
              <h3>{copy.link.miniTitle}</h3>
              <p className="muted small" style={{ marginTop: 4 }}>
                {copy.link.miniBody}
              </p>
            </div>
            <div className="row">
              <Link className="btn primary sm" href={`${LINK_BOOST_PATH}?id=${profileId}`}>
                <PayIcon name="link" /> {copy.link.miniCta}
              </Link>
              <Link className="btn sm" href={`${PROMOTE_PATH}?id=${profileId}`}>
                <PayIcon name="rocket" /> {copy.profile.promote}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
      {lines.length > 0 ? (
        <div className="panel pad" id="profile-contact">
          <div className="section-head">
            <h3>
              {copy.profile.contactTitle} · {businessName}
            </h3>
          </div>
          <div className="contact-lines">
            {lines.map((line) => (
              <a key={line.label} href={line.href} rel={line.href.startsWith("http") ? "nofollow ugc noopener" : undefined} target={line.href.startsWith("http") ? "_blank" : undefined}>
                <PayIcon name={line.icon} className="sm" /> {line.text}
              </a>
            ))}
          </div>
        </div>
      ) : null}
      {items.length > 0 ? (
        <div className="panel pad showcase-panel" id="profile-showcase">
          <div className="section-head">
            <h3>{copy.showcase.publicTitle}</h3>
            <span className="chip amber">{copy.common.sponsored}</span>
          </div>
          <div className="showcase-grid">
            {items.map((item) => (
              <article className="showcase" key={item.position}>
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a member's own https image, any host.
                  <img className="rgn-showcase-image" src={item.imageUrl} alt="" loading="lazy" />
                ) : (
                  <div className="show-icon">
                    <PayIcon name="sparkle" />
                  </div>
                )}
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
                {item.url ? (
                  <a className="textlink" href={item.url} target="_blank" rel="sponsored noopener">
                    {copy.showcase.viewOffer} <PayIcon name="external" className="sm" />
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
