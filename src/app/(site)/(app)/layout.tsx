import type { Metadata } from "next";
import { and, asc, eq, isNull, sql as raw } from "drizzle-orm";
import Link from "next/link";

import { AppSidebar, HeaderBrand } from "@/components/app-sidebar";
import { AppBottomNav } from "@/components/app-bottom-nav";
import { FeedbackButton } from "@/components/feedback-button";
import { MobileNav } from "@/components/mobile-nav";
import { NetworkAwareBell } from "@/components/network/network-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo, BrandMark } from "@/components/brand-logo";
import { CrispOnboarding } from "@/components/crisp-onboarding";
import { LiveChat } from "@/components/live-chat";
import { SidebarNav } from "@/components/sidebar-nav";
import { PhoneDailyClaim, SidebarCredits, SidebarUsage } from "@/components/sidebar-usage";
import { UserMenu } from "@/components/user-menu";
import { WebsiteSwitcher } from "@/components/dashboard/website-switcher";
import { isAdmin } from "@/lib/admin/guard";
import { networkHeaderData } from "@/lib/club/header-data";
import { partnerPortalLink } from "@/lib/partners/presentation/portal-link";
import { FEEDBACK_COPY } from "@/lib/feedback/copy";
import { requireSession } from "@/lib/auth-guard";
import { impactAccess } from "@/lib/impact/switch";
import { pendingConversions } from "@/lib/conversions/conversions";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { db } from "@/lib/db";
import { BUY_CREDITS_PATH } from "@/lib/credits/buy-credits";
import { addons, notifications, organization } from "@/lib/db/schema";
import { ConversionEvents } from "@/components/conversion-events";
import { ReferralClaim } from "@/components/referral-claim";
import { ResearchWatcher } from "@/components/research-watcher";
import { readReferralCookie } from "@/lib/referrals/cookie";
import { getLaunchState } from "@/lib/onboarding/launch";
import { localizeLaunchSteps } from "@/lib/onboarding/launch-copy";
import { FreePlanIndicator } from "@/components/free-plan/free-plan-indicator";
import { FreeUnlockHeader } from "@/components/free-plan/free-unlock-header";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import { websiteProjectKindOf, websiteProjectsHref } from "@/lib/website-projects/shared";
import { isWebsiteProjectMode, latestProjectKind, lockedToolsFor } from "@/lib/website-projects/project-mode";
import { ImprovementBubble } from "@/components/opportunities/improvement-bubble";
import { GrowPeriodNotice } from "@/components/points/grow-period-notice";
import { SetupTracker } from "@/components/setup-tracker";
import { getSubscription } from "@/lib/billing";
import { crispEmailSignature } from "@/lib/support/crisp-identity";
import { onboardingWelcomeOn, welcomeForLayout } from "@/lib/support/onboarding-welcome";
import { requireOrg } from "@/lib/tenant";
import {
  hasOnlySharedWork,
  listAccessibleWebsites,
} from "@/lib/websites/accessible";
import { readSelectedWebsite, resolveWebsiteId } from "@/lib/websites/selected";
import { addonsForMarket } from "@/lib/addons/market";
import { plannedArticlesCount } from "@/lib/articles/publishing-queue-count";
import { plural } from "@/lib/i18n/format";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";
import { websiteMarket } from "@/lib/addons/market-server";
import { ENGAGE_COPY } from "@/lib/i18n/network";
import { APP_NAV_COPY } from "@/lib/i18n/dec12-app-nav";
import { planLockFor } from "@/lib/plans/locked-dashboard";
import { safeSection } from "@/lib/safe-section";
import { IMPROVEMENT_BUBBLE_COPY } from "@/lib/i18n/improvement-bubble";
import { IMPROVEMENTS_NAV_OFF, improvementsNavEntry } from "@/lib/opportunities/nav";

/**
 * Every authenticated route is per-request by definition: it reads the
 * caller's session and their organization's data. Without this Next tries to
 * prerender them at build time, which needs the auth secrets and fails a
 * deploy on any host where they are set as runtime-only variables.
 */
export const dynamic = "force-dynamic";

/**
 * The signed-in app is never a search result. robots.ts already disallows its
 * main paths and a signed-out visitor is redirected to /sign-in, so this is the
 * page-level statement of the same rule, for any path the disallow list misses.
 */
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();

  /*
    requireOrg creates the workspace for an account that has none - see its
    comment. That recovery used to live here, but this layout renders in
    parallel with the page, so the page crashed before it ran.
  */
  const { orgId } = await requireOrg();

  /*
    Everything after the session and workspace checks that does not wait on
    another answer is read at the same time (8 Dec: some twenty lookups one
    after another made every move into the app slow, and "Back to app" from
    Admin sometimes ended on the global error screen).

    The header's extras - the Network's bell and account items, the partner
    portal link, the referral cookie, the conversions to report and the
    unread count - go through safeSection (lib/safe-section.ts): a failure
    there is logged and the page shows without it. The website list and the
    shared-work check still throw exactly as before.
  */
  const messages = getAppMessages(session.user.id);
  const [
    /**
     * Every website this person can open, for the switcher in the header and
     * to work out which one the sidebar's sections belong to: the workspace's
     * own, oldest first, then the ones shared with them, in the order they were
     * granted (lib/websites/accessible.ts).
     *
     * Not just the workspace's own any more. An invited editor is not in the
     * owner's workspace, and their own workspace is empty, so an owned-only
     * list gave them no switcher and a sidebar with nothing in it - the site
     * they were invited to was reachable only by typing its URL.
     *
     * FOR CHOOSING, NOT FOR READING. Every page these ids lead to checks access
     * again through requireWebsitePage; nothing below reads a site's data on
     * the strength of being in this list. Nor does the list carry any
     * organisation id, which matters because it is handed to the switcher, a
     * client component.
     */
    accessibleWebsites,
    remembered,
    /** See selectedOwned / sharedWorkOnly below. Request-cached: it reads the same list as above. */
    sharedWorkOnly,
    /** Plan name for the chat widget, so support can see what they pay for. */
    subscription,
    // Only admins see the link; the area itself 404s for everyone else.
    admin,
    { t, locale },
    org,
    activeAddons,
    unread,
    /**
     * A referral left by a /r/CODE visit is attached by <ReferralClaim>, a
     * Server Action, because clearing the cookie is a write and a render cannot
     * do it (lib/referrals/actions.ts). Reading it here is free; with no cookie
     * nothing is rendered and nothing runs.
     */
    referralPending,
    /** A sign-up or free-articles start not yet reported to Google (lib/conversions/conversions.ts). */
    conversions,
    // The cash partner portal, in the account menu of users who are partners (lib/partners).
    partnerPortal,
    // On the Network's pages the bell is the Network's and the account menu gains its items (design dashboardHeader).
    network,
  ] = await Promise.all([
    listAccessibleWebsites(),
    readSelectedWebsite(),
    hasOnlySharedWork(),
    getSubscription(orgId),
    isAdmin(),
    messages,
    db.query.organization.findFirst({
      where: eq(organization.id, orgId),
    }),
    /**
     * What the Add-ons menu expands into.
     *
     * The active catalogue, not what this account has bought: the item exists
     * to show people what they can buy, and a customer who has bought nothing
     * is exactly who it is for. Selected straight from the table rather than
     * through listAddons() because this is a render, not an action, and the
     * sidebar needs only the name.
     */
    db
      .select({ id: addons.id, slug: addons.slug, name: addons.name, kind: addons.kind })
      .from(addons)
      .where(eq(addons.isActive, true))
      .orderBy(asc(addons.sortOrder)),
    /**
     * Queried here rather than inside the bell so the badge is right on first
     * paint — a count that appears a moment after the page reads as a glitch.
     * The layout is already force-dynamic, so this adds a query, not a render.
     */
    safeSection(
      "unread notifications",
      async () => {
        const [unreadRow] = await db
          .select({ n: raw<number>`count(*)::int` })
          .from(notifications)
          .where(
            and(
              eq(notifications.organizationId, orgId),
              isNull(notifications.readAt),
            ),
          );
        return unreadRow?.n ?? 0;
      },
      0,
    ),
    safeSection("referral cookie", async () => Boolean(await readReferralCookie()), false),
    safeSection(
      "pending conversions",
      () =>
        pendingConversions(db, {
          userId: session.user.id,
          userCreatedAt: session.user.createdAt,
          organizationId: orgId,
        }),
      [],
    ),
    messages.then(({ locale: language }) =>
      safeSection("partner portal link", () => partnerPortalLink(session.user.id, language), null),
    ),
    messages.then(({ locale: language }) =>
      safeSection("Network header", () => networkHeaderData(session.user.id, language), {
        unread: 0,
        bellLabel: ENGAGE_COPY[language].notifications.title,
        account: null,
      }),
    ),
  ]);
  const partnerPortalLabel = partnerPortal ?? undefined;

  /**
   * The website to fall back to when the address does not name one.
   *
   * The last one chosen, or the first in the list - the oldest site they own,
   * or the first shared with them if they own none, the same default the
   * dashboard picks. The sidebar prefers the id in the URL and only uses this
   * when there is none — it knows the pathname on the client, and a layout
   * cannot read it without adding middleware for one value.
   */
  const fallbackWebsiteId = resolveWebsiteId(
    null,
    remembered,
    accessibleWebsites.map((site) => site.id),
  );
  const selected =
    accessibleWebsites.find((site) => site.id === fallbackWebsiteId) ?? null;

  /**
   * Whose site the shell is showing, which decides what it offers.
   *
   * selectedOwned: the selected site belongs to this workspace. Only then is
   * its launch checklist, its credits and its add-ons this person's business;
   * on a site shared with them those are the owner's, and offering them would
   * sell an invitee credits that can never be spent on the site they work on.
   *
   * sharedWorkOnly: they own nothing and came for somebody else's site - one
   * shared with them, or an invitation still waiting (hasOnlySharedWork in
   * lib/websites/accessible.ts, the same rule the setup entry pages use; the
   * list it reads is the request-cached one above). Their own workspace has
   * no site to buy add-ons or spend credits on, whichever site is selected -
   * including none, on the dashboard that lists only their invitations.
   * A dual-role user (own sites and shared ones) is NOT this - billing is
   * still theirs for their own sites.
   */
  const selectedOwned = selected?.access === "owner";
  const selectedShared = selected !== null && !selectedOwned;

  const [launch, plannedCount, market, newImprovements] = await Promise.all([
    /**
     * Whether to keep "Set up" in the sidebar, and what the floating tracker
     * should list.
     *
     * The LAUNCH state now, not the signup wizard's: signup is finished by the
     * time anyone sees this sidebar, and what is left is connecting the site,
     * auditing it, switching on the exchange and so on. Null when the workspace
     * has no website yet, in which case there is nothing to check off.
     *
     * Computed for a shared site too, but only `researching` is used from it
     * then (see ResearchWatcher below). getLaunchState reads nothing but rows
     * keyed on this website id - no workspace, plan or credit data - and the
     * guard on every page already lets this person read the site, so it tells
     * them nothing new. The checklist itself is the owner's to-do list, so it
     * stays off a guest's screen.
     */
    fallbackWebsiteId ? getLaunchState(fallbackWebsiteId) : null,
    /**
     * The orange count beside "Planned Articles" (client design, 2026-12-04):
     * articles ready to publish or review on the selected website - one this
     * person can open (it comes from accessibleWebsites). A failure only means
     * no badge (lib/articles/publishing-queue-count.ts). The sidebar shows it
     * only while that website is the one its links point at.
     */
    safeSection("planned articles count", () => plannedArticlesCount(fallbackWebsiteId), null),
    // An add-on for one country only (USA Local Citations): for a website in that market, or with none set (lib/addons/market.ts).
    selectedOwned ? safeSection("website market", () => websiteMarket(fallbackWebsiteId), null) : null,
    // Website improvements (lib/opportunities): in-app while switched on, with the selected owned website's "1 new".
    safeSection("website improvements", () => improvementsNavEntry.state(selectedOwned ? fallbackWebsiteId : null, orgId), IMPROVEMENTS_NAV_OFF),
  ]);
  const ownedLaunch = selectedOwned ? launch : null;

  /**
   * "Set up" in the sidebar: hidden when finished, when there is no website,
   * and on a shared site, where the steps are for the owner to take.
   */
  /*
    In the Network without a plan (19 Dec 2026): the whole menu stays, its
    tools lead to their locked views (lib/plans/locked-tools.ts), and there is
    nothing to set up yet. What refuses to work is the server, not this.
  */
  const planLock = selectedOwned && fallbackWebsiteId ? await safeSection("plan lock", () => planLockFor(orgId, fallbackWebsiteId, locale), null) : null;
  const onboardingComplete = ownedLaunch && !planLock ? ownedLaunch.live : true;
  /** The floating set-up panel shows: an owned site with required steps left (it renders nothing once live). */
  const showTracker = Boolean(ownedLaunch && fallbackWebsiteId && !ownedLaunch.live && !planLock);
  // The one count (lib/onboarding/progress.ts): Setup, the tracker and Tasks show the same.
  const setupProgress = ownedLaunch && !planLock
    ? { done: ownedLaunch.progress.done, total: ownedLaunch.progress.total }
    : null;

  /**
   * Add-ons are bought by this workspace for this workspace's sites. Hidden
   * for someone who owns no site but came for somebody else's, and while a
   * shared site is selected, where "buy credits" reads as buying them for
   * the site on screen - which they would not be. A brand-new customer with
   * nothing at all still sees them.
   */
  const hideAddons = sharedWorkOnly || selectedShared;

  /**
   * What the switcher needs and no more. The list's other columns (status,
   * dates, the URL) are not secrets, but nothing in the menu reads them and
   * every field handed to a client component is a field it can leak later.
   */
  const switcherWebsites = accessibleWebsites.map((site) => ({
    id: site.id,
    domain: site.domain,
    brandName: site.brandName,
    access: site.access,
  }));
  const switcherCurrent =
    switcherWebsites.find((site) => site.id === fallbackWebsiteId) ?? null;

  const plannedBadge =
    fallbackWebsiteId && plannedCount
      ? { websiteId: fallbackWebsiteId, count: plannedCount, label: plural(PUBLISHING_CENTER[locale].bannerTitle, plannedCount) }
      : null;

  const addonRows = addonsForMarket(activeAddons, market);

  /**
   * The credit packs collapse into one entry.
   *
   * There are three of them — 10, 25 and 50 link credits — which are one
   * offering at three prices, not three destinations. Listed separately they
   * fill the sidebar with near-identical lines and push the allowance strip
   * below the fold, while telling the customer nothing they cannot see on the
   * panel itself. Which size to buy is a decision made there.
   */
  const creditPack = addonRows.find((row) => row.kind === "credits");
  const sidebarAddons = [
    ...(creditPack ? [{ id: creditPack.id, name: t.app.nav.creditPacks, href: BUY_CREDITS_PATH }] : []),
    ...addonRows
      .filter((row) => row.kind !== "credits")
      .map((row) => {
        // "New website" and "Website redesign" have their own screen, and their names in the reader's language.
        const kind = websiteProjectKindOf(row.slug);
        // "Website improvements" opens its in-app page while switched on, with the new ones counted (12 Dec ticket).
        if (kind === "improvements") return improvementsNavEntry.addon(row.id, WEBSITE_PROJECT_COPY[locale].addons[kind].name, newImprovements, locale, websiteProjectsHref(kind));
        return kind
          ? { id: row.id, name: WEBSITE_PROJECT_COPY[locale].addons[kind].name, href: websiteProjectsHref(kind) }
          : { id: row.id, name: row.name };
      }),
  ];

  /**
   * Credits are shown beside an owned site only - see SidebarUsage's
   * showCredits. The same answer decides the pill beside the logo, the phone
   * header's pill and the check-in under "Earn Credits".
   */
  const showCredits = !selectedShared && !sharedWorkOnly;
  /*
    The Free plan's one-line indicator ("Free plan · 3 of 4 articles left ·
    Upgrade", lib/plans/free-plan.ts), for an owner on their Free website;
    nothing otherwise.
  */
  const freeIndicator =
    selectedOwned && fallbackWebsiteId ? <FreePlanIndicator websiteId={fallbackWebsiteId} organizationId={orgId} locale={locale} /> : null;
  const creditWords = t.app.credits;

  /*
    Website-project mode (Dec 8 ticket): projects, no website of their own and
    no growth plan - the growth tools show locked, with an upgrade popup, and
    the sidebar leads to the projects (lib/website-projects/project-mode.ts).
  */
  const ownWebsites = accessibleWebsites.filter((site) => site.access === "owner").length;
  const projectKind = ownWebsites === 0 && !sharedWorkOnly ? await latestProjectKind(orgId) : null;
  const { open: showImpact } = await impactAccess();
  const lockedTools = isWebsiteProjectMode({ ownWebsites, sharedWorkOnly, subscriptionStatus: subscription?.status, latestProjectKind: projectKind })
    ? lockedToolsFor(locale, projectKind)
    : null;

  /**
   * The live chat's onboarding welcome (lib/support/onboarding-welcome.ts):
   * whether to start the dashboard's 60-second wait for this person. Only
   * with the chat and the welcome switched on (onboardingWelcomeOn) and an
   * owned site whose setup is not finished; a failure here only means no
   * welcome.
   */
  const welcome =
    onboardingWelcomeOn() && ownedLaunch && fallbackWebsiteId && !planLock
      ? await safeSection(
          "onboarding welcome",
          () =>
            welcomeForLayout({
              userId: session.user.id,
              organizationId: orgId,
              accountCreatedAt: new Date(session.user.createdAt),
              ownsWorkspace: !sharedWorkOnly,
              setupComplete: ownedLaunch.live,
            }),
          false,
        )
      : false;

  /*
    Feedback, dark mode and notifications: in the header, and at 720px and
    narrower - where Daniel's phone header (13 Dec 2026) keeps only the logo,
    the credits, "Unlock the full power" and the avatar - at the top of the
    menu drawer that the bottom bar's "More" opens.
  */
  const headerTools = (
    <>
      {/* Ideas and problems, straight to RepGet's team (lib/feedback). Only this language's words go to the browser. */}
      <FeedbackButton copy={FEEDBACK_COPY[locale]} locale={locale} accountEmail={session.user.email} />
      <ThemeToggle label={t.app.common.darkMode} />
      {/* Count rendered on the server so the badge is right on first paint. */}
      <NetworkAwareBell initialUnread={unread} t={t.app.auth} networkUnread={network.unread} networkLabel={network.bellLabel} />
    </>
  );

  return (
    /*
      The client's layout (2026-11-02): a full-height sidebar with the logo,
      the credits and the website arrows at its top, and the page beside it
      under a slim bar with feedback, theme, notifications and the account.
      On a phone the sidebar is the menu sheet and the bar carries the logo
      and the credits instead; at 720px and narrower the page also gets the
      bottom menu bar (Daniel's design, 13 Dec 2026, components/app-bottom-nav.tsx).
    */
    <div className="flex min-h-svh bg-muted/30">
      <AppSidebar
        header={
          <div className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <Link href="/dashboard" aria-label="RepGet" className="flex items-center">
              <BrandLogo height={22} priority />
            </Link>
            <div className="ml-auto flex items-center gap-0.5">
              {showCredits ? <SidebarCredits organizationId={orgId} t={t.app.nav} tc={creditWords} /> : null}
              {/*
                The website switcher, as the arrows beside the credits. Hidden
                with no websites: an empty menu offering nothing to switch to
                is worse than no menu.
              */}
              {switcherCurrent ? (
                <WebsiteSwitcher websites={switcherWebsites} current={switcherCurrent} iconOnly={t.app.nav.switchWebsite} t={t.app.dash} />
              ) : null}
            </div>
          </div>
        }
        footer={
          /*
            "Earn Credits" and the daily check-in, pinned under the menu. No
            check-in on a shared site or for someone who owns nothing: `orgId`
            is this person's own workspace, so it would offer THEM credits
            they cannot spend there.
          */
          <>
            {freeIndicator}
            <SidebarUsage organizationId={orgId} showCredits={showCredits} locale={locale} t={t.app.nav} />
          </>
        }
      >
        <SidebarNav
          t={t.app.nav}
          onboardingComplete={onboardingComplete}
          setupProgress={setupProgress}
          selectedWebsiteId={fallbackWebsiteId}
          defaultWebsiteId={accessibleWebsites[0]?.id ?? null}
          addons={sidebarAddons}
          hideAddons={hideAddons}
          hideCredits={sharedWorkOnly}
          showImpact={showImpact}
          plannedBadge={plannedBadge}
          locked={lockedTools}
          planLock={planLock}
        />
      </AppSidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 720px and narrower: the phone top bar of Daniel's design (repget-planned-articles-v3.html .topbar: 53px, 15px sides, 11px gaps; 11px / 7px under 380px). */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 max-[720px]:h-[53px] max-[720px]:gap-[11px] max-[720px]:px-[15px] max-[379px]:gap-[7px] max-[379px]:px-[11px]">
          <MobileNav
            t={t.app.nav}
            websites={switcherWebsites}
            currentWebsite={switcherCurrent}
            switcherText={t.app.dash}
            closeLabel={t.app.common.close}
            onboardingComplete={onboardingComplete}
            setupProgress={setupProgress}
            selectedWebsiteId={fallbackWebsiteId}
            defaultWebsiteId={accessibleWebsites[0]?.id ?? null}
            addons={sidebarAddons}
            hideAddons={hideAddons}
            hideCredits={sharedWorkOnly}
            showImpact={showImpact}
            plannedBadge={plannedBadge}
            locked={lockedTools}
            planLock={planLock}
            tools={headerTools}
            toolsLabel={APP_NAV_COPY[locale].tools}
            footer={
              <>
                {freeIndicator}
                <SidebarUsage organizationId={orgId} showCredits={showCredits} locale={locale} t={t.app.nav} />
              </>
            }
          />
          <HeaderBrand>
            {/* The mark and the word, as the design's phone .brand (the mark alone only on the narrowest screens). */}
            <Link href="/dashboard" aria-label="RepGet" className="flex items-center">
              <span className="min-[330px]:hidden">
                <BrandMark size={24} />
              </span>
              <span className="hidden min-[330px]:inline-flex">
                <BrandLogo height={22} priority />
              </span>
            </Link>
          </HeaderBrand>
          {/* On a phone the credits sit in this bar, where the sidebar's are out of sight. */}
          {showCredits ? (
            <div className="flex items-center gap-1 md:hidden">
              <SidebarCredits organizationId={orgId} t={t.app.nav} tc={creditWords} />
              {/* Not in the design's phone header: at 720px and narrower the check-in is in the menu drawer (SidebarUsage, under "More"). */}
              <span className="flex items-center max-[720px]:hidden">
                <PhoneDailyClaim organizationId={orgId} locale={locale} />
              </span>
            </div>
          ) : null}

          <div className="ml-auto flex items-center gap-1 max-[720px]:gap-2 max-[379px]:gap-[7px]">
            {selectedOwned && fallbackWebsiteId ? <FreeUnlockHeader websiteId={fallbackWebsiteId} locale={locale} /> /* Free 3-article flow (12 Dec 2026) */ : null}
            {/* In the menu drawer at 720px and narrower (headerTools above). */}
            <div className="flex items-center gap-1 max-[720px]:hidden">{headerTools}</div>
            {/* The admin link lives in the account menu, which every authenticated layout renders. */}
            <UserMenu
              phoneCompact
              name={session.user.name}
              email={session.user.email}
              image={session.user.image}
              isAdmin={admin}
              adminLabel={t.app.common.admin}
              partnerPortalLabel={partnerPortalLabel}
              network={network.account ?? undefined}
            />
          </div>
        </header>

        {referralPending ? <ReferralClaim /> : null}
        {conversions.length > 0 ? <ConversionEvents events={conversions} /> : null}
        {/*
          A TINTED CONTENT AREA, so the white cards on it read as cards: the
          client found white-on-white pages "too white". Pages centre
          themselves (PageShell).
        */}
        {/*
          Room under the page for the floating "Set up" pill, which is fixed
          112px+ from the bottom right (components/setup-tracker.tsx): without
          it, the end of a page sat underneath. Only while the tracker shows,
          and only from sm, where it is drawn at all.
        */}
        {/*
          720px and narrower: the design's phone content padding (19px 14px
          88px), the bottom clear of the bottom menu bar below.
        */}
        {/*
          Each of these at least --rg-float-clear: what floats over the bottom
          right while it shows (the "Set up" badge, the publishing reminder
          stacked above it) says how high it reaches, so the last line of a
          page scrolls clear of it (components/floating-clearance.ts; tester,
          2026-12-15). The fixed values hold until the browser has measured.
        */}
        <main
          className={`min-w-0 flex-1 bg-muted/40 px-4 pt-6 md:px-8 md:pt-8 max-[720px]:px-[14px] max-[720px]:pt-[19px] max-[720px]:pb-[max(calc(88px+env(safe-area-inset-bottom)),var(--rg-float-clear,0px))] ${showTracker ? "pb-[max(1.5rem,var(--rg-float-clear,0px))] sm:pb-[max(11rem,var(--rg-float-clear,0px))]" : "pb-[max(1.5rem,var(--rg-float-clear,0px))] md:pb-[max(2rem,var(--rg-float-clear,0px))]"}`}
        >
          {/* A free Grow period that ends within two days, on the selected website (docs/points.md). */}
          {selectedOwned && selected ? <GrowPeriodNotice websiteId={selected.id} domain={selected.domain} locale={locale} /> : null}
          {children}
        </main>
      </div>

      {/* The phone's bottom menu bar: Home, Network, Articles, Growth, More (the drawer above). Hidden above 720px. */}
      <AppBottomNav
        copy={APP_NAV_COPY[locale]}
        selectedWebsiteId={fallbackWebsiteId}
        defaultWebsiteId={accessibleWebsites[0]?.id ?? null}
        locked={lockedTools}
        planLock={planLock}
      />

      {/*
        Chat here as well as on the marketing site — the brief asks for it on
        the whole website, and a customer with a problem is more likely to ask
        from inside the product than to find the contact page.

        Identified, unlike the anonymous marketing widget. Crisp sees the
        email, name, workspace and plan, and nothing else: page contents are
        never sent, so a customer's own data stays out of a third party.
      */}
      {/*
        The floating setup panel, above the chat launcher. Renders nothing once
        the required steps are done, when there is no website yet, or when the
        selected website is one shared with this person - its launch steps are
        the owner's to take, and several (connecting the site, the exchange)
        are refused to anyone but the owner anyway.
      */}
      {ownedLaunch && showTracker ? (
        <SetupTracker steps={localizeLaunchSteps(ownedLaunch.steps, locale)} t={t.app.common} />
      ) : null}
      {/* A website improvement nobody has opened yet, beside the "Set up" icon (Daniel, 15 Dec 2026). */}
      {newImprovements.latest ? (
        <ImprovementBubble id={newImprovements.latest.id} href={newImprovements.latest.href} besideSetup={showTracker} copy={IMPROVEMENT_BUBBLE_COPY[locale]} />
      ) : null}
      {/*
        Every screen follows a content plan being built, not only Planned
        Articles. Any selected site, shared ones included: an editor waiting
        on research wants the page to update as much as the owner does, and
        all this renders is a refresh timer.
      */}
      {launch?.researching ? <ResearchWatcher /> : null}

      <LiveChat
        user={{
          email: session.user.email,
          name: session.user.name,
          organization: org?.name ?? null,
          plan: subscription?.planName ?? null,
          emailSignature: crispEmailSignature(session.user.email),
          /*
            What the onboarding spec asks Crisp to know (ticket 2026-11-19):
            ids to find the account in the admin, the subscription status
            ("trialing" is the trial), setup progress and the app language.
          */
          data: {
            user_id: session.user.id,
            workspace_id: orgId,
            subscription_status: subscription?.status ?? "none",
            setup_complete: onboardingComplete,
            ...(setupProgress ? { setup_steps_done: `${setupProgress.done}/${setupProgress.total}` } : {}),
            language: locale,
          },
        }}
      />
      {welcome && ownedLaunch && fallbackWebsiteId ? (
        <CrispOnboarding websiteId={fallbackWebsiteId} baselineDone={ownedLaunch.doneCount} />
      ) : null}
    </div>
  );
}
