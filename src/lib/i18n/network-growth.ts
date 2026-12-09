import type { Locale } from "@/lib/i18n/config";

import { GROWTH_DE, GROWTH_ES, GROWTH_FR, GROWTH_IT, GROWTH_RO } from "./network-growth-locales";

/**
 * The Network growth gap build's words (design repget-network-rewards-edition.html:
 * analyticsPage + export-analytics, checkoutOffer "Create a post first",
 * verifyPage + verifyModal + linkBoostModal, proPage reward / downgrade,
 * reputationPage wallet card, the collaboration flow behind "Complete a
 * collaboration"), in the six languages - formal address, like
 * lib/i18n/network.ts. Templates use {placeholders} (lib/i18n/format.ts);
 * network-growth.test.ts checks every language has every string with the
 * English placeholders. The design's demo wording ("Sample", "demo",
 * "simulate") is left out.
 */

export type GrowthCopy = {
  analytics: {
    exportCsv: string;
    exportTitle: string;
    exportBody: string;
    explorePro: string;
    allTime: string;
    followers: string;
    impressions: string;
    lifetime: string;
    sourcesTitle: string;
    proPreview: string;
    sources: { explore: string; feed: string; direct: string; search: string };
    sourcesNote: string;
    impressionsCol: string;
    commentsCol: string;
    firstMonth: string;
    monthN: string;
    latest: string;
    referralTitle: string;
    referralSignups: string;
    referralValidated: string;
    referralPending: string;
    referralCredits: string;
    referralRp: string;
    referralLocked: string;
    referralInvite: string;
    csvMetric: string;
    csvPeriod: string;
    csvValue: string;
  };
  promote: { createFirstTitle: string; createFirstBody: string };
  verify: {
    openIntegrations: string;
    connectWebsite: string;
    manageIntegration: string;
    verifyWebsite: string;
    methodsButton: string;
    modalTitle: string;
    modalSub: string;
    linkTitle: string;
    linkActive: string;
    linkFree: string;
    linkEnhance: string;
    manageLink: string;
    linkModalTitle: string;
    copyFirst: string;
  };
  pro: {
    rewardAccess: string;
    rewardEnds: string;
    switchFree: string;
    switchTitle: string;
    switchBody: string;
    switched: string;
  };
  rp: { walletTitle: string; walletSub: string; wallet: string; collabManage: string; collabWaiting: string };
  collab: {
    title: string;
    subtitle: string;
    requestTitle: string;
    partner: string;
    partnerHint: string;
    what: string;
    whatHint: string;
    send: string;
    sent: string;
    incoming: string;
    outgoing: string;
    active: string;
    done: string;
    confirm: string;
    decline: string;
    withdraw: string;
    reviewLabel: string;
    reviewHint: string;
    saveReview: string;
    reviewed: string;
    waitingReview: string;
    theirReview: string;
    completedOn: string;
    empty: string;
    findPartners: string;
    fair: string;
    statuses: { pending: string; confirmed: string; declined: string; cancelled: string };
    errors: { no_profile: string; partner: string; self: string; title: string; open: string; not_found: string; review: string; state: string; rate: string; generic: string };
    profileTitle: string;
    profileBody: string;
    profileCta: string;
  };
};

const en: GrowthCopy = {
  analytics: {
    exportCsv: "Export CSV",
    exportTitle: "Unlock analytics export",
    exportBody: "CSV export is a Business Pro feature.",
    explorePro: "Explore Pro",
    allTime: "All time",
    followers: "Followers",
    impressions: "Content impressions",
    lifetime: "Lifetime totals",
    sourcesTitle: "Discovery sources",
    proPreview: "Pro preview",
    sources: { explore: "Explore directory", feed: "Community feed", direct: "Direct / shared", search: "External search" },
    sourcesNote: "Where visitors to your profile came from, measured from the page that sent them. Not website traffic.",
    impressionsCol: "Impressions",
    commentsCol: "Comments",
    firstMonth: "First month",
    monthN: "Month {n}",
    latest: "Latest",
    referralTitle: "Referral analytics",
    referralSignups: "Sign-ups from your link",
    referralValidated: "Validated",
    referralPending: "Pending",
    referralCredits: "Credits earned",
    referralRp: "Reputation earned",
    referralLocked: "See who joined through your invitation link and what it earned you with Business Pro.",
    referralInvite: "Invite friends",
    csvMetric: "Metric",
    csvPeriod: "Period",
    csvValue: "Value",
  },
  promote: { createFirstTitle: "Create a post first", createFirstBody: "You need an existing post before you can promote it." },
  verify: {
    openIntegrations: "Open integrations",
    connectWebsite: "Connect your website",
    manageIntegration: "Connect / manage integration",
    verifyWebsite: "Verify website",
    methodsButton: "Verification methods",
    modalTitle: "Verify your website",
    modalSub: "Select a proof-of-ownership method.",
    linkTitle: "Website link visibility",
    linkActive: "Your spotlight is active.",
    linkFree: "Your free profile already includes a website link.",
    linkEnhance: "Enhance its placement in your profile and Explore.",
    manageLink: "Manage website link",
    linkModalTitle: "Website link spotlight",
    copyFirst: "Copy a badge before checking its placement.",
  },
  pro: {
    rewardAccess: "Reward access",
    rewardEnds: "Your free Pro reward ends in {count} days. No payment or automatic renewal.",
    switchFree: "Switch to Free",
    switchTitle: "Switch to Network Free?",
    switchBody: "Your public profile will remain active. At the end of the period you paid, Pro-only tools will be locked and ads will return.",
    switched: "Done. Pro stays active until the end of the period you paid, then your profile moves to Network Free.",
  },
  rp: { walletTitle: "Credits", walletSub: "Spendable promotion wallet", wallet: "Wallet", collabManage: "Your collaborations", collabWaiting: "{count} waiting for you" },
  collab: {
    title: "Collaborations",
    subtitle: "Confirm the work you did together with other members. Both sides confirm and review, then each earns +150 Reputation.",
    requestTitle: "Request a collaboration",
    partner: "Partner's @handle",
    partnerHint: "The Network profile you worked with.",
    what: "What did you work on together?",
    whatHint: "Shown to both of you, 3 to 160 characters.",
    send: "Send request",
    sent: "Request sent. {name} can confirm it on their Collaborations page.",
    incoming: "Waiting for your confirmation",
    outgoing: "Requests you sent",
    active: "Confirmed · reviews",
    done: "Completed",
    confirm: "Confirm",
    decline: "Decline",
    withdraw: "Withdraw",
    reviewLabel: "Your review of {name}",
    reviewHint: "20 to 600 characters, visible to both of you.",
    saveReview: "Save review",
    reviewed: "Your review is saved.",
    waitingReview: "Waiting for the review of {name}.",
    theirReview: "Review by {name}",
    completedOn: "Completed on {date} · +150 Reputation each",
    empty: "No collaborations yet. Find partners in Explore and ask them to confirm a project you did together.",
    findPartners: "Find partners",
    fair: "Each pair of profiles earns the reward once. Both members confirm and review; RepGet may remove abusive requests.",
    statuses: { pending: "Waiting", confirmed: "Confirmed", declined: "Declined", cancelled: "Withdrawn" },
    errors: {
      no_profile: "This profile is not yours.",
      partner: "No visible Network profile has that handle.",
      self: "Choose another member's profile, not one of your own.",
      title: "Describe the project in 3 to 160 characters.",
      open: "A request to this profile is already waiting.",
      not_found: "This request no longer exists.",
      review: "Write a review of 20 to 600 characters.",
      state: "This request has already been answered.",
      rate: "Too many requests today. Please try again tomorrow.",
      generic: "Something went wrong. Please try again.",
    },
    profileTitle: "Worked with {name}?",
    profileBody: "Ask them to confirm the collaboration. Once both of you confirm and review, each earns +150 Reputation.",
    profileCta: "Request a collaboration",
  },
};

export const GROWTH_COPY: Record<Locale, GrowthCopy> = { en, es: GROWTH_ES, fr: GROWTH_FR, it: GROWTH_IT, de: GROWTH_DE, ro: GROWTH_RO };
