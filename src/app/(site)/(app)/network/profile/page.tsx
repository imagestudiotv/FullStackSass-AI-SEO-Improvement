import type { Metadata } from "next";
import Link from "next/link";

import { Avatar } from "@/components/network/avatar";
import { Icon } from "@/components/network/icon";
import { ProfileForm } from "@/components/network/profile-form";
import { requireSession } from "@/lib/auth-guard";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { EDIT_PROFILE_PATH, isDofollow, linkFollowed, profilePath } from "@/lib/club/links";
import { ownedProfiles } from "@/lib/club/ownership";
import { LINK_BOOST_PATH } from "@/lib/club/pay-config";
import { reframeSource } from "@/lib/club/profile-crop";
import { profileMedia } from "@/lib/club/profile-data";
import { proState } from "@/lib/club/pro";
import { getProfileByHandle } from "@/lib/club/profiles";
import { getContacts } from "@/lib/club/showcase";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { storedImagePath } from "@/lib/images/storage";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { NETWORK_PROFILE_DEC17_COPY } from "@/lib/i18n/dec17-network-profile";
import { NETWORK_SEARCH_COPY } from "@/lib/i18n/dec17-network-search";
import { NETWORK_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";
import { siteUrl } from "@/lib/site-url";

import "@/components/network/network.css";
import "@/components/network/network-dec12.css";
import "@/components/network/profile.css";

/**
 * /network/profile - edit one's Network profile(s): the logo and cover
 * (with the reframe editor, 12 Dec 2026), the details, the additional
 * website pages and the social network links; hide or show them; and see
 * the website link's state (dofollow by plan, purchase, badge or as one of
 * RepGet's own, or nofollow and how to change it). One profile per website;
 * ?id= picks one.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Edit my profile | RepGet Network" };

type Props = { searchParams: Promise<{ id?: string }> };

export default async function NetworkProfileEditPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const copy = NETWORK_COPY[locale];
  const owned = await ownedProfiles(session.user.id);
  const chosen = owned.find((profile) => profile.id === search.id) ?? owned[0] ?? null;
  const profile = chosen ? await getProfileByHandle(chosen.handle) : null;

  if (!chosen || !profile) {
    return (
      <div className="rgn rgn-in-app">
        <div className="rgn-app">
          <div className="panel empty">
            <Icon name="user" />
            <h3>{copy.edit.noProfileTitle}</h3>
            <p>{copy.edit.noProfileBody}</p>
            <Link className="btn primary" href="/websites/new">
              <Icon name="plus" /> {copy.edit.addWebsite}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [forced, contacts, media, pro] = await Promise.all([
    forceNofollowEnabled(),
    getContacts(profile.id),
    profileMedia(profile.id),
    proState(profile.id)
      .then((state) => state.pro)
      .catch(() => false),
  ]);
  const own = isDofollow({ source: profile.dofollowSource, until: profile.dofollowUntil }, forced);
  // RepGet's own host and team profiles are always followed (lib/club/links.ts profileLinkRel): the chip says what the link is.
  const internal = !own && linkFollowed(own, profile.websiteUrl, profile.team, forced);
  const dofollow = own || internal;
  const linkState = internal
    ? DEC12_NETWORK_COPY[locale].dofollow.team
    : forced
    ? copy.edit.linkForced
    : !dofollow
      ? copy.edit.linkNone
      : profile.dofollowSource === "plan"
        ? copy.edit.linkPlan
        : profile.dofollowSource === "purchase"
          ? copy.edit.linkPurchase
          : copy.edit.linkBadge;
  const badge = `<a href="${siteUrl()}/@${profile.handle}">RepGet Network: ${profile.businessName.replace(/[<>&"]/g, "")}</a>`;

  return (
    <div className="rgn rgn-in-app">
      <div className="rgn-app">
        <div className="page-head">
          <div>
            <div className="eyebrow">{copy.network}</div>
            <h1>{PROFILE_COPY[locale].edit.modalTitle}</h1>
            <p>{PROFILE_COPY[locale].edit.modalSub}</p>
          </div>
          <Link className="btn" href={profilePath(locale, profile.handle)}>
            <Icon name="user" /> {copy.edit.viewPublic}
          </Link>
        </div>
        {owned.length > 1 ? (
          <div className="rgn-filters">
            {owned.map((item) => (
              <Link key={item.id} className={`btn sm ${item.id === chosen.id ? "soft" : ""}`} href={`${EDIT_PROFILE_PATH}?id=${item.id}`}>
                {item.businessName}
              </Link>
            ))}
          </div>
        ) : null}
        {/* Keyed by profile: switching ?id= between owned profiles is a client navigation, and
            without the key the form would keep the previous profile's values (profile-form.tsx). */}
        <div key={profile.id} className="profile-grid member-profile-grid">
          <section className="stack">
            <div className="panel pad">
              <div className="row" style={{ marginBottom: 14 }}>
                <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} />
                <div className="grow">
                  <b>{profile.businessName}</b>
                  <div className="muted small">
                    @{profile.handle} · {profile.visibility === "visible" ? copy.edit.visible : copy.edit.hidden}
                  </div>
                </div>
              </div>
              <ProfileForm
                profileId={profile.id}
                visible={profile.visibility === "visible"}
                initial={{
                  businessName: profile.businessName,
                  handle: profile.handle,
                  description: profile.description ?? "",
                  about: profile.about ?? "",
                  websiteUrl: profile.websiteUrl ?? "",
                  category: profile.category ?? "",
                  country: profile.country ?? "",
                  email: contacts?.email ?? "",
                }}
                links={media.links}
                socials={media.socials}
                pro={pro}
                images={{
                  logoUrl: profile.logoUrl ?? null,
                  coverUrl: media.coverUrl,
                  logoSource: reframeSource(profile.id, { shown: profile.logoUrl, kept: media.logoSourceUrl, crop: media.logoCrop }, storedImagePath),
                  coverSource: reframeSource(profile.id, { shown: media.coverUrl, kept: media.coverSourceUrl, crop: media.coverCrop }, storedImagePath),
                }}
                openTo={{ values: media.openTo ?? [], ...NETWORK_PROFILE_DEC17_COPY[locale].openTo, options: NETWORK_SEARCH_COPY[locale].intents }}
                extra={DEC12_NETWORK_COPY[locale]}
                copy={{
                  ...PROFILE_COPY[locale].edit,
                  handle: copy.edit.handle,
                  save: copy.edit.save,
                  saved: copy.edit.saved,
                  hide: copy.edit.hide,
                  show: copy.edit.show,
                  generic: PROFILE_COPY[locale].common.generic,
                  errors: { ...PROFILE_COPY[locale].edit.errors },
                }}
              />
            </div>
            <div className="panel pad stack">
              <div className="section-head">
                <h3>{copy.edit.linkTitle}</h3>
                <span className={`chip ${dofollow ? "green" : "neutral"}`}>{dofollow ? "dofollow" : "nofollow"}</span>
              </div>
              <p className="sub">{linkState}</p>
              {!dofollow && !forced ? (
                <>
                  <b>{copy.edit.badgeTitle}</b>
                  <textarea className="rgn-badge-code" readOnly rows={2} value={badge} aria-label={copy.edit.badgeTitle} />
                  <span className="muted small">{copy.edit.badgeHint}</span>
                  {/* The paid side: dofollow free with the badge, or bought (docs/network.md "Monetisation"). */}
                  <Link className="btn primary" href={`${LINK_BOOST_PATH}?id=${profile.id}`}>
                    <Icon name="link" /> {NETWORK_PAY_COPY[locale].link.miniCta}
                  </Link>
                  {profile.websiteId ? (
                    <Link className="btn" href={`/billing?site=${encodeURIComponent(profile.websiteId)}`}>
                      <Icon name="arrow" /> Grow / Scale
                    </Link>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
