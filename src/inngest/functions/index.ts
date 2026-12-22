/**
 * Barrel of every Inngest function.
 *
 * serve() reads this list. A function that is not in `functions` silently never
 * runs — no error, no warning — so register it here and nowhere else.
 *
 * test-retry is deliberately NOT registered. It is a demo function proving
 * step memoisation, and registering it exposes a live endpoint that anyone
 * able to send events could trigger in production. The file is kept because
 * it documents the memoisation guarantee the paid jobs depend on.
 */
import { activateExchange } from "./activate-exchange";
import { analyzeWebsite } from "./analyze-website";
import { auditWebsite } from "./audit-website";
import { blogAutopilotRun, blogAutopilotSchedule } from "./blog-autopilot";
import { blogRewriteBatch } from "./blog-rewrite";
import { blogTeamEngagement } from "./blog-team-engagement";
import { blogTranslationDraft } from "./blog-translation";
import { checkGeo } from "./check-geo";
import { collectAuthority } from "./collect-authority";
import { generateArticle } from "./generate-article";
import { importAnalytics, importAnalyticsDaily } from "./import-analytics";
import { indexArticles } from "./index-articles";
import { findLiveArticles } from "./find-live-articles";
import { freeFlow } from "./free-flow";
import { partnerCommissionsSweep, partnerProviderEvent, partnerTiersDaily } from "./partner-commissions";
import { partnerApplicationNotice, partnerCashNotice, partnerWelcome } from "./partner-onboarding";
import { partnerPayoutsMonthly, partnerPayoutsSweep, partnerSettlementExecute } from "./partner-payouts";
import { partnerReconciliation } from "./partner-reconciliation";
import { billingMaintenance, deliverOutbox, paidAcquisitionMaintenance } from "./maintenance";
import { publishArticleJob } from "./publish-article";
import { emailBroadcastsDue, sendEmailBroadcast } from "./email-broadcasts";
import { firstContentPlan } from "./first-content-plan";
import { firstVisibilityQuestions, regenerateVisibilityQuestions } from "./first-visibility-questions";
import { renewalReplan } from "./renewal-replan";
import { researchKeywords } from "./research-keywords";
import { scheduledArticles } from "./scheduled-articles";
import { refreshSiteInventories } from "./site-inventory";
import { translateLiveArticles } from "./article-translations";
import { verifyBacklinks } from "./verify-backlinks";
import { backlinkProfilesWeekly, backlinkRecheckMonthly } from "./backlink-matching-v2";
import { publishSocialPost, socialSuggestionsDaily, suggestSocial } from "./social-media";
import { makeVideo, publishVideoJob, suggestVideoIdeasJob, videoFollowupDaily, videoIdeasDaily } from "./videos";
import { chatCleanupDaily } from "./chat";
import { websiteProjectFilesCleanup } from "./website-project-files";
import { opportunitiesDaily, opportunitiesScan } from "./opportunities";
import { monthlyBannerMake, monthlyBannerSchedule } from "./monthly-banner";
import { clubBackfill, clubBadgeWeekly, clubDaily, clubEnsureProfile, clubFirstUpvote } from "./club";
import { clubPayDaily } from "./club-pay";
import { clubWeeklyReport } from "./club-weekly";
import { clubTeamComments } from "./club-team-comments";
import { impactSnapshotsDaily } from "./impact";
import { crispDigestDaily } from "./support-crisp";
import { lifecycleConfirmReminder, lifecycleHourly, lifecycleSignup, lifecycleWeeklySummary, lifecycleWeeklySummaryOne, lifecycleWinback } from "./lifecycle-emails";

export const functions = [
  activateExchange,
  // The Network (docs/network.md).
  clubEnsureProfile,
  clubBackfill,
  clubDaily,
  // A new Network profile's first team upvote, an hour after it is created.
  clubFirstUpvote,
  clubBadgeWeekly,
  // The Network's paid side: Pro's monthly promo credits.
  clubPayDaily,
  // The Network's weekly visibility report notification.
  clubWeeklyReport,
  // The team profiles' automatic comments on a new post (22 Dec 2026), while Admin's switch is on.
  clubTeamComments,
  analyzeWebsite,
  auditWebsite,
  researchKeywords,
  renewalReplan,
  firstContentPlan,
  firstVisibilityQuestions,
  regenerateVisibilityQuestions,
  generateArticle,
  verifyBacklinks,
  checkGeo,
  publishArticleJob,
  scheduledArticles,
  importAnalytics,
  importAnalyticsDaily,
  deliverOutbox,
  paidAcquisitionMaintenance,
  billingMaintenance,
  collectAuthority,
  indexArticles,
  findLiveArticles,
  freeFlow,
  blogAutopilotRun,
  blogAutopilotSchedule,
  blogRewriteBatch,
  blogTeamEngagement,
  blogTranslationDraft,
  refreshSiteInventories,
  translateLiveArticles,
  partnerWelcome,
  partnerApplicationNotice,
  partnerCashNotice,
  partnerProviderEvent,
  partnerCommissionsSweep,
  partnerTiersDaily,
  partnerReconciliation,
  partnerPayoutsMonthly,
  partnerSettlementExecute,
  partnerPayoutsSweep,
  socialSuggestionsDaily,
  suggestSocial,
  publishSocialPost,
  videoIdeasDaily,
  suggestVideoIdeasJob,
  makeVideo,
  publishVideoJob,
  videoFollowupDaily,
  chatCleanupDaily,
  // Website project files, six months after the project ends (lib/website-projects/service.ts).
  websiteProjectFilesCleanup,
  // The daily Crisp digest to the admins; inert without the Crisp API token (lib/support/crisp-digest.ts).
  crispDigestDaily,
  // Lifecycle emails (docs/emails.md): nothing is sent until Admin -> Emails is switched on.
  lifecycleSignup,
  lifecycleConfirmReminder,
  lifecycleHourly,
  lifecycleWeeklySummary,
  lifecycleWeeklySummaryOne,
  lifecycleWinback,
  // Email broadcasts (Admin -> Email broadcasts): nothing is sent until an administrator sends or schedules one.
  sendEmailBroadcast,
  emailBroadcastsDue,
  // Website improvement opportunities (lib/opportunities): nothing runs until Admin -> Opportunities is switched on.
  opportunitiesDaily,
  opportunitiesScan,
  // Backlink matching v2 (lib/backlinks/v2): weekly site profiles, monthly re-check; idle while its switch is off.
  backlinkProfilesWeekly,
  backlinkRecheckMonthly,
  // RepGet Impact (docs/impact.md): the day's totals of every project, for its chart.
  impactSnapshotsDaily,
  // The monthly banner and its email (docs/monthly-banner.md): nothing runs until Admin -> Monthly banners is switched on.
  monthlyBannerSchedule,
  monthlyBannerMake,
];
