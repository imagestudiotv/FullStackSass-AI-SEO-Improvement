import type { AchievementCategory, ChallengeId, MilestoneId, RewardTask, RpLevelKey, RpReason } from "@/lib/club/engage-config";
import type { Locale } from "@/lib/i18n/config";

import { ENGAGE_DE, ENGAGE_ES, ENGAGE_FR, ENGAGE_IT, ENGAGE_RO } from "./network-engage-locales";

/**
 * The Network's engagement words (docs/network.md, "Wave 2"), from the
 * design repget-network-rewards-edition.html (reputation, rewards and
 * streaks, achievements, challenges, polls, comments, saved, notifications,
 * verification & badge, invitations), in the six languages - formal
 * address, like lib/i18n/network.ts. Exported from there as ENGAGE_COPY.
 * Templates use {placeholders} (lib/i18n/format.ts); network.test.ts checks
 * every language has every string with the English placeholders.
 */

type Named = { name: string; desc: string };

export type EngageCopy = {
  menu: { growth: string; reputation: string; challenges: string; saved: string; notifications: string; verify: string };
  common: { signin: string; generic: string; close: string; copy: string; copied: string; noProfileTitle: string; noProfileBody: string; addWebsite: string };
  levels: Record<RpLevelKey, Named>;
  rp: {
    title: string;
    subtitle: string;
    kicker: string;
    heroBody: string;
    levelLine: string;
    thisMonth: string;
    currentLevel: string;
    achievements: string;
    plusRp: string;
    progressOf: string;
    toNext: string;
    highest: string;
    balanceTitle: string;
    balanceSub: string;
    earnTitle: string;
    earnSub: string;
    tasks: Record<RpReason, { name: string; desc: string; action: string }>;
    completed: string;
    yourAchievements: string;
    unlockedCount: string;
    activityTitle: string;
    activityChip: string;
    activityEmpty: string;
    reasons: Record<RpReason, string>;
    from: string;
    trackTitle: string;
    trackChip: string;
    current: string;
    unlocked: string;
    levelMin: string;
    fairTitle: string;
    fairBody: string;
    yourReputation: string;
    reputation: string;
    viewProgress: string;
    viewLevel: string;
    rankModalTitle: string;
    currentLevelSmall: string;
    thresholdPlus: string;
    earnedTotal: string;
    badgeLabel: string;
  };
  achievements: {
    title: string;
    unlocked: string;
    locked: string;
    all: string;
    progress: string;
    allAchievements: string;
    none: string;
    noneFilter: string;
    groupCount: string;
    openCollection: string;
    categories: Record<AchievementCategory, string>;
    items: Record<string, Named>;
  };
  rewards: {
    eyebrow: string;
    title: string;
    intro: string;
    streakTitle: string;
    days: string;
    personalBest: string;
    bestDays: string;
    todayDone: string;
    todayPending: string;
    resets: string;
    todayTitle: string;
    completeOf: string;
    completed: string;
    pending: string;
    tasks: Record<RewardTask, { title: string; desc: string }>;
    milestonesTitle: string;
    oneTime: string;
    milestones: Record<MilestoneId, { title: string; reward: string; desc: string }>;
    claimed: string;
    claim: string;
    toGo: string;
    progressDays: string;
    progressReferrals: string;
    claimedNow: string;
    errors: Record<"no_profile" | "not_ready" | "claimed" | "no_workspace" | "blocked" | "unknown", string>;
    growTitle: string;
    growBody: string;
    invite: string;
    dayLabel: string;
    dailyTitle: string;
    dailyStreakOne: string;
    dailyStreakMany: string;
    dailyToday: string;
    dailyCounts: string;
    dailyKeep: string;
    dailyView: string;
    /** The Pro reward while the profile already has Pro (design: "Available when on Free"). */
    availableOnFree: string;
  };
  invite: {
    title: string;
    lead: string;
    body: string;
    reward: string;
    rewardSub: string;
    qualified: string;
    pending: string;
    credits: string;
    linkLabel: string;
    copyLink: string;
    shareOn: string;
    shareText: string;
  };
  challenges: {
    title: string;
    subtitle: string;
    eyebrow: string;
    heroTitle: string;
    heroBody: string;
    items: Record<ChallengeId, { title: string; desc: string; type: string }>;
    duration: string;
    completed: string;
    inProgress: string;
    join: string;
    complete: string;
    share: string;
    footnote: string;
    errors: Record<"no_profile" | "unknown" | "not_joined", string>;
  };
  comments: {
    comment: string;
    discussion: string;
    placeholder: string;
    replyTo: string;
    reply: string;
    cancel: string;
    send: string;
    helpful: string;
    report: string;
    reported: string;
    alreadyReported: string;
    remove: string;
    removed: string;
    options: string;
    errors: Record<"no_profile" | "hidden" | "not_found" | "empty" | "too_long" | "rate" | "own", string>;
  };
  polls: {
    poll: string;
    question: string;
    option: string;
    addOption: string;
    removeOption: string;
    note: string;
    votesOne: string;
    votesMany: string;
    recorded: string;
    author: string;
    choose: string;
    publish: string;
    errors: Record<"options" | "question" | "empty" | "too_long" | "rate" | "no_profile" | "hidden" | "link" | "not_found" | "option" | "own" | "already", string>;
  };
  saved: { title: string; subtitle: string; posts: string; profiles: string; emptyTitle: string; emptyBody: string; explore: string; save: string; saved: string };
  notifications: {
    title: string;
    subtitle: string;
    markAll: string;
    all: string;
    unread: string;
    emptyUnreadTitle: string;
    emptyUnreadBody: string;
    emptyAllBody: string;
    someone: string;
    kinds: {
      post_upvote: string;
      comment: string;
      reply: string;
      message: string;
      level_up: string;
      level_upText: string;
      reward: string;
      rewardText: string;
      referral: string;
      referralText: string;
      verified: string;
      verifiedText: string;
    };
  };
  verify: {
    title: string;
    subtitle: string;
    viewProfile: string;
    ownership: string;
    verified: string;
    notVerified: string;
    noDomain: string;
    intro: string;
    step1Title: string;
    step1Body: string;
    step2Title: string;
    step2Body: string;
    methods: Record<"dns" | "meta" | "file", string>;
    instructions: Record<"dns" | "meta" | "file", string>;
    type: string;
    host: string;
    value: string;
    fileName: string;
    content: string;
    copyCode: string;
    check: string;
    checking: string;
    success: string;
    failed: Record<"dns" | "meta" | "file", string>;
    verifiedOn: string;
    lastChecked: string;
    notice: string;
    rpNote: string;
    badgeTitle: string;
    badgeBody: string;
    badgeOk: string;
    badgeMissing: string;
    badgeNever: string;
    checkBadge: string;
    errors: Record<"no_profile" | "no_domain" | "cooldown" | "not_found" | "no_website", string>;
    chip: string;
    chipTitle: string;
  };
};

const en: EngageCopy = {
  menu: { growth: "GROW YOUR VISIBILITY", reputation: "Reputation", challenges: "Challenges", saved: "Saved", notifications: "Notifications", verify: "Verification & badge" },
  common: {
    signin: "Sign in to continue.",
    generic: "Something went wrong. Please try again.",
    close: "Close",
    copy: "Copy",
    copied: "Copied",
    noProfileTitle: "You do not have a Network profile yet",
    noProfileBody: "Every website you add to RepGet gets a free public profile in the Network.",
    addWebsite: "Add a website",
  },
  levels: {
    newcomer: { name: "Newcomer", desc: "A new member of the Network." },
    contributor: { name: "Contributor", desc: "An active, helpful community member." },
    established: { name: "Established", desc: "A member with a record of meaningful contributions." },
    advanced: { name: "Advanced", desc: "A highly active and influential contributor." },
    elite: { name: "Elite", desc: "Outstanding, sustained contributions to the Network." },
  },
  rp: {
    title: "Reputation",
    subtitle: "Build a credible presence through meaningful contributions.",
    kicker: "YOUR NETWORK REPUTATION",
    heroBody: "Earn trust through contribution. Your reputation can never be bought or spent.",
    levelLine: "Level {level} · {name}",
    thisMonth: "THIS MONTH",
    currentLevel: "CURRENT LEVEL",
    achievements: "ACHIEVEMENTS",
    plusRp: "+{amount} Reputation",
    progressOf: "{total} / {next} Reputation",
    toNext: "{amount} Reputation to {name}",
    highest: "Highest level reached",
    balanceTitle: "Reputation",
    balanceSub: "Earned status · non-spendable",
    earnTitle: "Earn reputation",
    earnSub: "Contribution rewards",
    tasks: {
      profile_complete: { name: "Complete your public profile", desc: "Add a meaningful about text, tagline, category and location.", action: "Edit profile" },
      domain_verified: { name: "Verify domain ownership", desc: "One-time reward after a successful ownership check.", action: "Verify website" },
      first_post: { name: "Publish your first approved post", desc: "One-time reward for a genuine community contribution.", action: "Create post" },
      post_upvote: { name: "Receive a genuine upvote", desc: "Other eligible members only. Maximum 5 rewarded votes per day.", action: "Join discussion" },
      helpful: { name: "Write a helpful comment", desc: "Rewarded only after a helpful endorsement. Maximum 3 per day.", action: "Explore feed" },
      referral: { name: "Refer an active member", desc: "Reward after validated activation, not just registration.", action: "Invite members" },
      collaboration: { name: "Complete a collaboration", desc: "Mutual confirmation and review required.", action: "Find partners" },
      weekly: { name: "Contributor of the week", desc: "Editorial recognition for exceptional contributions.", action: "Explore feed" },
    },
    completed: "Completed",
    yourAchievements: "Your achievements",
    unlockedCount: "{count} unlocked",
    activityTitle: "Reputation activity",
    activityChip: "Earned, never purchased",
    activityEmpty: "Your contributions will appear here.",
    reasons: {
      profile_complete: "Complete your profile",
      domain_verified: "Verified domain",
      first_post: "First approved post",
      post_upvote: "Community upvote",
      helpful: "Helpful endorsement",
      referral: "Validated referral",
      collaboration: "Confirmed collaboration",
      weekly: "Contributor of the week",
    },
    from: "{reason} · {name}",
    trackTitle: "Level progression",
    trackChip: "5 levels",
    current: "Current",
    unlocked: "Unlocked",
    levelMin: "{amount} Reputation",
    fairTitle: "Fair by design",
    fairBody:
      "No points for buying credits, upgrading to Pro, self-voting or repetitive activity. Verification remains a separate proof of ownership. Reputation never guarantees a followed backlink.",
    yourReputation: "Your reputation",
    reputation: "Reputation",
    viewProgress: "View progress",
    viewLevel: "View level",
    rankModalTitle: "Network reputation",
    currentLevelSmall: "Current level",
    thresholdPlus: "{amount}+ Reputation",
    earnedTotal: "{amount} earned Reputation",
    badgeLabel: "{name}: {level} reputation badge. View levels.",
  },
  achievements: {
    title: "Achievements",
    unlocked: "Unlocked",
    locked: "Locked",
    all: "All",
    progress: "Progress",
    allAchievements: "All achievements",
    none: "No achievements unlocked yet.",
    noneFilter: "No achievements in this filter.",
    groupCount: "{earned} of {total}",
    openCollection: "{count} achievements unlocked",
    categories: { getting_started: "Getting started", participation: "Participation", connections: "Connections", visibility: "Visibility", reputation: "Reputation" },
    items: {
      "early-adopter": { name: "Early Adopter", desc: "Join during the founding period." },
      verified: { name: "Verified", desc: "Verify your current website domain." },
      "profile-complete": { name: "Profile Complete", desc: "Complete your public profile." },
      "first-publication": { name: "First Publication", desc: "Publish your first approved post." },
      "rising-star": { name: "Rising Star", desc: "Earn 500 reputation." },
      collaborator: { name: "Collaborator", desc: "Complete a confirmed collaboration." },
      connector: { name: "Connector", desc: "Reach 100 followers." },
      "community-voice": { name: "Community Voice", desc: "Receive 3 helpful endorsements." },
      influential: { name: "Influential", desc: "Earn 5,000 reputation." },
      "top-contributor": { name: "Top Contributor", desc: "Receive a weekly editorial award." },
      "network-legend": { name: "Network Legend", desc: "Earn 50,000 reputation." },
      "first-reply": { name: "First Reply", desc: "Reply to another member’s comment." },
      "conversation-starter": { name: "Conversation Starter", desc: "Write 5 comments or replies." },
      "discussion-builder": { name: "Discussion Builder", desc: "Write 25 comments or replies." },
      "first-applause": { name: "First Applause", desc: "Receive your first post upvote." },
      "getting-noticed": { name: "Getting Noticed", desc: "Receive 25 post upvotes." },
      "community-favorite": { name: "Community Favorite", desc: "Receive 100 post upvotes." },
      "audience-impact": { name: "Audience Impact", desc: "Receive 500 post upvotes." },
      "first-follower": { name: "First Follower", desc: "Welcome your first follower." },
      "growing-circle": { name: "Growing Circle", desc: "Reach 50 followers." },
      "network-magnet": { name: "Network Magnet", desc: "Reach 500 followers." },
      "profile-discovery": { name: "Profile Discovery", desc: "Receive 1,000 profile views." },
      "in-the-spotlight": { name: "In the Spotlight", desc: "Receive 5,000 profile views." },
      "website-explorer": { name: "Website Explorer", desc: "Receive 50 website clicks." },
      "traffic-builder": { name: "Traffic Builder", desc: "Receive 100 website clicks." },
      "regular-publisher": { name: "Regular Publisher", desc: "Publish 5 posts." },
      "creative-momentum": { name: "Creative Momentum", desc: "Publish 15 posts." },
      "trusted-feedback": { name: "Trusted Feedback", desc: "Receive 3 profile feedback entries." },
      "open-to-connect": { name: "Open to Connect", desc: "Follow 5 profiles." },
      "network-ambassador": { name: "Network Ambassador", desc: "Refer your first validated active member." },
    },
  },
  rewards: {
    eyebrow: "MAKE EVERY DAY COUNT",
    title: "Network Rewards",
    intro: "Earn rewards for meaningful participation. Reputation stays earned; credits and benefits are separate.",
    streakTitle: "Your activity streak",
    days: "days",
    personalBest: "Personal best",
    bestDays: "{count} days",
    todayDone: "Today is complete. Come back tomorrow.",
    todayPending: "One qualifying activity counts as an active day.",
    resets: "Missing a day resets the current streak.",
    todayTitle: "Today's activities",
    completeOf: "{done}/3 complete",
    completed: "Completed",
    pending: "Pending",
    tasks: {
      contribution: { title: "Publish an approved post", desc: "A useful, approved publication." },
      upvote: { title: "Receive a genuine upvote", desc: "An eligible vote from another member." },
      helpful: { title: "Receive a helpful endorsement", desc: "A validated contribution or comment." },
    },
    milestonesTitle: "Milestone rewards",
    oneTime: "One-time rewards",
    milestones: {
      "streak-7": { title: "7-day streak", reward: "5 credits", desc: "Use them toward your next promotion." },
      "streak-14": { title: "14-day streak", reward: "10 credits", desc: "Keep building your visibility." },
      "streak-30": { title: "30-day streak", reward: "Free 24-hour profile boost", desc: "A sponsored placement, separate from organic ranking." },
      "referral-5": { title: "5 validated referrals", reward: "7 days of Business Pro", desc: "One free reward trial. No automatic renewal." },
    },
    claimed: "Claimed",
    claim: "Claim reward",
    toGo: "{count} to go",
    progressDays: "{current} / {target} days",
    progressReferrals: "{current} / {target} referrals",
    claimedNow: "{reward} claimed",
    errors: {
      no_profile: "This reward belongs to a profile you do not manage.",
      not_ready: "This reward is not available yet.",
      claimed: "This reward was already claimed.",
      no_workspace: "This reward needs a website workspace.",
      blocked: "This reward is available when you are on Network Free.",
      unknown: "This reward does not exist.",
    },
    growTitle: "Grow with friends",
    growBody: "5 credits + 100 Reputation for each validated referral.",
    invite: "Invite friends",
    dayLabel: "Day {day}",
    dailyTitle: "Your daily progress",
    dailyStreakOne: "day streak",
    dailyStreakMany: "days streak",
    dailyToday: "Today's activities",
    dailyCounts: "Today counts toward your streak.",
    dailyKeep: "Complete a qualifying activity today to keep your streak going.",
    dailyView: "View rewards",
    availableOnFree: "Available when on Free",
  },
  invite: {
    title: "Invite friends",
    lead: "Good connections grow together.",
    body: "Invite founders, creators and businesses to join the Network.",
    reward: "5 credits + 100 Reputation",
    rewardSub: "For each validated referral: a verified email and a website added",
    qualified: "Qualified invites",
    pending: "Waiting for validation",
    credits: "Credits earned",
    linkLabel: "Your invitation link",
    copyLink: "Copy invite link",
    shareOn: "Share on {channel}",
    shareText: "Join me on RepGet Network. Connect, get discovered and grow together.",
  },
  challenges: {
    title: "Challenges",
    subtitle: "Small, practical growth experiments to help you build better habits and learn from the Network.",
    eyebrow: "GROW TOGETHER",
    heroTitle: "Make progress worth sharing.",
    heroBody: "Choose a challenge, track your participation and share your results with the community.",
    items: {
      "seven-day-sprint": {
        title: "The 7-day growth sprint",
        desc: "Choose one growth hypothesis, one meaningful change and one metric to track. Share what you learn after seven days.",
        type: "Growth experiment",
      },
      "landing-feedback": {
        title: "The landing page challenge",
        desc: "Post your headline, target audience and call to action. Give another member practical, specific feedback.",
        type: "Community feedback",
      },
      "visibility-week": {
        title: "One week of visibility",
        desc: "Complete your profile, publish a helpful post and connect with three relevant members of the Network.",
        type: "Profile growth",
      },
    },
    duration: "{count} days",
    completed: "Completed",
    inProgress: "In progress",
    join: "Join challenge",
    complete: "Mark complete",
    share: "Share your results",
    footnote: "Challenge progress is saved to your profile. Self-reported completion does not grant reputation points.",
    errors: { no_profile: "You need a Network profile to join.", unknown: "This challenge does not exist.", not_joined: "Join the challenge first." },
  },
  comments: {
    comment: "Comment",
    discussion: "Discussion ({count})",
    placeholder: "Add a useful comment…",
    replyTo: "Reply to {name}…",
    reply: "Reply",
    cancel: "Cancel",
    send: "Comment",
    helpful: "Helpful",
    report: "Report",
    reported: "Reported. Thank you.",
    alreadyReported: "You already reported this comment.",
    remove: "Delete",
    removed: "Deleted",
    options: "Comment options",
    errors: {
      no_profile: "You need a Network profile to comment.",
      hidden: "Your profile is hidden. Show it again to comment.",
      not_found: "This post or comment is no longer available.",
      empty: "Write a comment first.",
      too_long: "Comments can be up to 1,200 characters.",
      rate: "You have reached today's comment limit.",
      own: "You cannot upvote your own comment.",
    },
  },
  polls: {
    poll: "Poll",
    question: "Ask a question…",
    option: "Option {n}",
    addOption: "Add option",
    removeOption: "Remove option {n}",
    note: "Polls cannot be edited once someone has voted.",
    votesOne: "{count} vote",
    votesMany: "{count} votes",
    recorded: "Vote recorded",
    author: "Author view",
    choose: "Choose one option",
    publish: "Post",
    errors: {
      options: "Add 2 to 6 different options of up to 100 characters.",
      question: "Questions can be up to 300 characters.",
      empty: "Write your question first.",
      too_long: "This question is too long.",
      rate: "You have reached today's posting limit.",
      no_profile: "You need a Network profile to do this.",
      hidden: "Your profile is hidden. Show it again to post.",
      link: "This link is not valid.",
      not_found: "This poll is no longer available.",
      option: "Choose one of the options.",
      own: "You cannot vote in your own poll.",
      already: "Your profile has already voted in this poll.",
    },
  },
  saved: {
    title: "Saved",
    subtitle: "Keep useful posts and interesting people in one place.",
    posts: "Posts",
    profiles: "Profiles",
    emptyTitle: "Nothing saved yet",
    emptyBody: "Use the bookmark icon on any item to keep it here.",
    explore: "Explore Network",
    save: "Save",
    saved: "Saved",
  },
  notifications: {
    title: "Notifications",
    subtitle: "Stay close to the conversations and opportunities that matter.",
    markAll: "Mark all as read",
    all: "All",
    unread: "Unread ({count})",
    emptyUnreadTitle: "All caught up",
    emptyUnreadBody: "No unread notifications.",
    emptyAllBody: "No notifications yet. Upvotes, comments, messages and rewards will appear here.",
    someone: "A member",
    kinds: {
      post_upvote: "{name} upvoted your post",
      comment: "{name} commented on your post",
      reply: "{name} replied to your comment",
      message: "New message from {name}",
      level_up: "Level {level} unlocked",
      level_upText: "You are now {name} on RepGet Network.",
      reward: "Network reward unlocked",
      rewardText: "{reward} was added to your account.",
      referral: "A referral was validated",
      referralText: "+100 Reputation and {amount} credits for your invitation.",
      verified: "Website verified",
      verifiedText: "{domain} is verified on your profile.",
    },
  },
  verify: {
    title: "Verification & badge",
    subtitle: "Build trust and make your website more visible.",
    viewProfile: "View your profile",
    ownership: "Website ownership",
    verified: "Verified",
    notVerified: "Not verified",
    noDomain: "No domain connected",
    intro: "Prove that you own or manage your website. Verification is free for all members.",
    step1Title: "Connect your website",
    step1Body: "Your website is connected to your RepGet dashboard.",
    step2Title: "Verify ownership",
    step2Body: "Use a DNS TXT record, meta tag or verification file.",
    methods: { dns: "DNS TXT", meta: "Meta tag", file: "HTML file" },
    instructions: {
      dns: "Add a TXT record in your domain DNS settings.",
      meta: "Add this meta tag inside the homepage head element.",
      file: "Upload a text file to your website root.",
    },
    type: "Type",
    host: "Host",
    value: "Value",
    fileName: "File name",
    content: "Content",
    copyCode: "Copy code",
    check: "Verify website",
    checking: "Checking…",
    success: "Your website is verified.",
    failed: {
      dns: "We could not find the TXT record yet. DNS changes can take a few hours.",
      meta: "We could not find the meta tag on your homepage.",
      file: "We could not find the file with this code at your website root.",
    },
    verifiedOn: "Verified on {date} ({method}).",
    lastChecked: "Last checked {date}.",
    notice: "Verification confirms ownership, not a followed backlink.",
    rpNote: "+100 Reputation, once, after a successful ownership check.",
    badgeTitle: "Link to RepGet (badge)",
    badgeBody: "Free profiles become dofollow while their homepage links to RepGet. Paste this link anywhere on your homepage, for example in the footer. We check it every week.",
    badgeOk: "Badge found: your website link is dofollow.",
    badgeMissing: "No link to RepGet found on your homepage yet.",
    badgeNever: "Not checked yet.",
    checkBadge: "Check my badge now",
    errors: {
      no_profile: "This profile is not yours to verify.",
      no_domain: "Add your website address to your profile first.",
      cooldown: "Please wait a few seconds before checking again.",
      not_found: "This profile no longer exists.",
      no_website: "Add your website address to your profile first.",
    },
    chip: "Verified",
    chipTitle: "Website ownership verified",
  },
};

export const ENGAGE_COPY: Record<Locale, EngageCopy> = { en, es: ENGAGE_ES, fr: ENGAGE_FR, it: ENGAGE_IT, de: ENGAGE_DE, ro: ENGAGE_RO };
