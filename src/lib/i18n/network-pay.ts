import type { Locale } from "@/lib/i18n/config";

import { NETWORK_PAY_DE, NETWORK_PAY_ES, NETWORK_PAY_FR, NETWORK_PAY_IT, NETWORK_PAY_RO } from "./network-pay-translations";

/**
 * The Network's paid side in words (docs/network.md, "Monetisation"), from
 * the design (repget-network-rewards-edition.html: proPage, promotePage and
 * its `offers`, linkBoostContents, analyticsPage, showcaseCheckout), in the
 * six languages - formal address, like lib/i18n/network.ts. Templates use
 * {placeholders} (lib/i18n/format.ts); network-pay.test.ts checks every
 * language has every string with the English placeholders.
 */

export type OfferCopy = { label: string; title: string; desc: string; duration: string; cta: string };

export type NetworkPayCopy = {
  menu: { analytics: string; promote: string; link: string; credits: string; pro: string };
  common: {
    payCard: string;
    payPayPal: string;
    payCredits: string;
    comingSoon: string;
    comingSoonBody: string;
    working: string;
    close: string;
    cancel: string;
    sponsored: string;
    featured: string;
    noProfile: string;
    addWebsite: string;
    chooseProfile: string;
    paid: { success: string; pending: string; cancelled: string; failed: string };
    errors: {
      signin: string;
      generic: string;
      unavailable: string;
      no_profile: string;
      team: string;
      hidden: string;
      already_pro: string;
      already_dofollow: string;
      needs_pro: string;
      post: string;
      request: string;
      credits: string;
    };
  };
  pro: {
    title: string;
    subtitle: string;
    promotions: string;
    eyebrow: string;
    heading: string;
    body: string;
    monthly: string;
    yearly: string;
    freeTitle: string;
    freeBody: string;
    forever: string;
    perMonth: string;
    perYear: string;
    currentPlan: string;
    forBusinesses: string;
    proBody: string;
    freeFeatures: string[];
    proFeatures: string[];
    yourFreeProfile: string;
    upgrade: string;
    yourAnalytics: string;
    includedPlan: string;
    includedTeam: string;
    renews: string;
    ends: string;
    paidUntil: string;
    cancelRenewal: string;
    renewalCancelled: string;
    paypalNote: string;
    toolsTitle: string;
    contactTitle: string;
    contactHint: string;
    contactEmail: string;
    contactPhone: string;
    contactPage: string;
    contactBooking: string;
    saveContacts: string;
    saved: string;
    contactErrors: { email: string; phone: string; contact_url: string; booking_url: string };
    showcaseLink: string;
    growthTitle: string;
    growthBody: string;
    growthCta: string;
    notice: string;
  };
  promote: {
    title: string;
    subtitle: string;
    credits: string;
    kicker: string;
    heading: string;
    body: string;
    performance: string;
    suggested: string;
    orCredits: string;
    oneTime: string;
    offers: Record<"quick_boost" | "featured_profile" | "visibility_plus" | "promote_post" | "sponsored_article" | "newsletter_spotlight", OfferCopy>;
    notice: string;
    modalTitle: string;
    target: string;
    post: string;
    noPosts: string;
    createPost: string;
    method: string;
    creditsOption: string;
    creditsCost: string;
    cardOption: string;
    paypalOption: string;
    disclaimer: string;
    confirm: string;
    requestEmail: string;
    requestWebsite: string;
    requestMessage: string;
    requestHint: string;
    done: string;
    campaigns: string;
    noCampaigns: string;
    running: string;
    scheduled: string;
    ended: string;
    cancelledCampaign: string;
    until: string;
    starts: string;
  };
  credits: {
    title: string;
    subtitle: string;
    promote: string;
    balance: string;
    separate: string;
    proAllowance: string;
    getPro: string;
    packsTitle: string;
    pack: string;
    perCredit: string;
    buy: string;
    history: string;
    noHistory: string;
    date: string;
    description: string;
    amount: string;
    kinds: { purchase: string; pro_allowance: string; reward: string; spend: string; refund: string; adjustment: string };
  };
  analytics: {
    title: string;
    subtitle: string;
    days: string;
    pro: string;
    views: string;
    clicks: string;
    upvotes: string;
    followers: string;
    vsPrevious: string;
    noActivity: string;
    viewsOverTime: string;
    engagement: string;
    unlock: string;
    topContent: string;
    postCol: string;
    upvotesCol: string;
    view: string;
    noPosts: string;
    notice: string;
  };
  link: {
    title: string;
    subtitle: string;
    viewProfile: string;
    stateTitle: string;
    noWebsite: string;
    boostTitle: string;
    boostIntro: string;
    freeTitle: string;
    freeBody: string;
    copyHint: string;
    copied: string;
    weekly: string;
    or: string;
    paidTitle: string;
    perYear: string;
    paidBody: string;
    activateYear: string;
    foreverTitle: string;
    foreverBody: string;
    activateForever: string;
    active: string;
    includedPlan: string;
    disclaimer: string;
    miniTitle: string;
    miniBody: string;
    miniCta: string;
  };
  showcase: {
    title: string;
    subtitle: string;
    needsPro: string;
    eyebrow: string;
    heading: string;
    body: string;
    oneTime: string;
    features: string[];
    unlock: string;
    slot: string;
    itemTitle: string;
    itemDescription: string;
    itemUrl: string;
    itemImage: string;
    save: string;
    remove: string;
    saved: string;
    errors: { position: string; title: string; description: string; url: string; image: string };
    publicTitle: string;
    viewOffer: string;
  };
  profile: { contactTitle: string; email: string; phone: string; contactPage: string; booking: string; promote: string };
};

const en: NetworkPayCopy = {
  menu: { analytics: "Analytics", promote: "Promote", link: "Website link", credits: "Credits & referrals", pro: "Business Pro" },
  common: {
    payCard: "Pay by card",
    payPayPal: "Pay with PayPal",
    payCredits: "Pay with credits",
    comingSoon: "Coming soon",
    comingSoonBody: "Online payment for this option opens soon.",
    working: "Please wait…",
    close: "Close",
    cancel: "Cancel",
    sponsored: "Sponsored",
    featured: "Featured",
    noProfile: "Add a website to get your Network profile first.",
    addWebsite: "Add a website",
    chooseProfile: "Profile",
    paid: {
      success: "Thank you. Your payment is confirmed; it can take a minute to show here.",
      pending: "Your payment is being confirmed. This page shows it as soon as it arrives.",
      cancelled: "The payment was cancelled. Nothing was charged.",
      failed: "The payment did not go through. Nothing was charged.",
    },
    errors: {
      signin: "Please sign in again.",
      generic: "Something went wrong. Please try again.",
      unavailable: "This option is not available right now.",
      no_profile: "This profile is not yours, or no longer exists.",
      team: "RepGet's own profiles already have every feature.",
      hidden: "Show your profile in the Network first.",
      already_pro: "This profile already has Business Pro.",
      already_dofollow: "This profile's website link is already dofollow.",
      needs_pro: "This is a Business Pro feature.",
      post: "Choose one of your own published posts.",
      request: "Enter a valid email, website and a short description.",
      credits: "Not enough promotional credits: {price} needed, {balance} available.",
    },
  },
  pro: {
    title: "Business Pro",
    subtitle: "More tools to turn your Network presence into business growth.",
    promotions: "One-time promotions",
    eyebrow: "Make your presence count",
    heading: "Grow your visibility. On your terms.",
    body: "Stay free forever, or unlock advanced tools when your business is ready.",
    monthly: "Monthly",
    yearly: "Yearly · save 27%",
    freeTitle: "Network Free",
    freeBody: "For anyone who wants to be part of the Network.",
    forever: "forever",
    perMonth: "month",
    perYear: "year",
    currentPlan: "Current plan",
    forBusinesses: "For active businesses",
    proBody: "For people who want to get more out of their presence.",
    freeFeatures: [
      "Public profile and custom @handle",
      "Website link and public contact details",
      "Follow, publish, comment and save",
      "Free domain ownership verification",
      "10 direct messages per day",
      "Basic visibility statistics",
      "Explore the Network and discover members",
    ],
    proFeatures: [
      "Everything in Network Free",
      "30 direct messages per day",
      "Optional three-item showcase (€4.99 one time)",
      "Advanced visibility and referral analytics",
      "Additional profile contact options",
      "5 promotional credits every month",
      "Ad-free Network experience",
    ],
    yourFreeProfile: "Your free profile",
    upgrade: "Upgrade to Pro",
    yourAnalytics: "Your Pro analytics",
    includedPlan: "Business Pro is included in your RepGet plan.",
    includedTeam: "RepGet profile: every Pro feature is on.",
    renews: "Renews on {date}.",
    ends: "Active until {date}; it will not renew.",
    paidUntil: "Paid until {date} (PayPal, no automatic renewal).",
    cancelRenewal: "Cancel renewal",
    renewalCancelled: "Renewal cancelled. Pro stays active until the end of the period you paid.",
    paypalNote: "With PayPal you pay one period in advance; it does not renew automatically.",
    toolsTitle: "Your Pro tools",
    contactTitle: "Additional contact options",
    contactHint: "Business contact details shown on your public profile while you have Pro. Leave a field empty to hide it.",
    contactEmail: "Business email",
    contactPhone: "Business phone",
    contactPage: "Contact page",
    contactBooking: "Booking or appointment link",
    saveContacts: "Save contact options",
    saved: "Saved",
    contactErrors: {
      email: "Enter a valid email address.",
      phone: "Enter a valid phone number.",
      contact_url: "Enter a web address like https://example.com/contact.",
      booking_url: "Enter a web address like https://example.com/book.",
    },
    showcaseLink: "Products & services showcase",
    growthTitle: "Already a RepGet Growth subscriber?",
    growthBody: "Business Pro is included in the Starter, Grow and Scale plans.",
    growthCta: "Explore RepGet plans",
    notice: "Business Pro is a visibility and functionality upgrade. A dofollow website link comes with a paid RepGet plan, the RepGet badge on your website or the website link upgrade.",
  },
  promote: {
    title: "Promote your business",
    subtitle: "Choose the right way to reach more people, whenever you need it.",
    credits: "{count} credits",
    kicker: "REPGET NETWORK / VISIBILITY",
    heading: "Be seen by the right people.",
    body: "Give your profile, content and business a bigger stage with clearly labeled sponsored placements.",
    performance: "View performance",
    suggested: "Suggested",
    orCredits: "Or {count} promotional credits",
    oneTime: "One-time purchase",
    offers: {
      quick_boost: { label: "Quick visibility", title: "Quick Boost", desc: "Sponsored visibility for your public profile in Explore for 24 hours.", duration: "24 hours", cta: "Boost now" },
      featured_profile: { label: "Featured placement", title: "Featured Profile", desc: "A week of labeled featured placement in the Network directory.", duration: "7 days", cta: "Feature my profile" },
      visibility_plus: { label: "Sustained reach", title: "Visibility Plus", desc: "A 30-day sponsored profile campaign across eligible Network placements.", duration: "30 days", cta: "Choose visibility" },
      promote_post: { label: "Content promotion", title: "Promote a Post", desc: "Put an existing post in a clearly labeled sponsored feed placement.", duration: "3 days", cta: "Promote a post" },
      sponsored_article: {
        label: "Editorial feature",
        title: "RepGet Blog Feature",
        desc: "Request a dedicated sponsored article introducing your business, product or service on the RepGet blog. Includes editorial review and a link to your website.",
        duration: "Editorial review",
        cta: "Request a feature",
      },
      newsletter_spotlight: { label: "Audience spotlight", title: "Newsletter Spotlight", desc: "Request a sponsored feature in a future Network newsletter.", duration: "Editorial review", cta: "Get featured" },
    },
    notice: "Sponsored visibility is separate from earned reputation and always labeled.",
    modalTitle: "Create your campaign",
    target: "Choose a target",
    post: "Post to promote",
    noPosts: "You need a published post before you can promote it.",
    createPost: "Create a post",
    method: "Payment method",
    creditsOption: "Promotional credits ({count} available)",
    creditsCost: "{count} credits",
    cardOption: "Card",
    paypalOption: "PayPal",
    disclaimer: "Placement is labeled Sponsored. This is not a purchase of backlinks, guaranteed clicks or organic votes.",
    confirm: "Confirm",
    requestEmail: "Contact email",
    requestWebsite: "Website",
    requestMessage: "What would you like featured?",
    requestHint: "Our team reviews every request and contacts you by email.",
    done: "Done. Your campaign is on.",
    campaigns: "Your campaigns",
    noCampaigns: "No campaigns yet.",
    running: "Running",
    scheduled: "Scheduled",
    ended: "Ended",
    cancelledCampaign: "Stopped",
    until: "until {date}",
    starts: "starts {date}",
  },
  credits: {
    title: "Promotional credits",
    subtitle: "Pay for promotions with credits. They are separate from your RepGet credits and never expire.",
    promote: "Promote",
    balance: "promotional credits available",
    separate: "Promotional credits pay for Network promotions only.",
    proAllowance: "Business Pro adds {count} credits every month.",
    getPro: "Get {count} free credits every month with Business Pro",
    packsTitle: "Top up your credits",
    pack: "{count} credits",
    perCredit: "€1 per credit",
    buy: "Buy",
    history: "History",
    noHistory: "No movements yet.",
    date: "Date",
    description: "Description",
    amount: "Credits",
    kinds: { purchase: "Credit purchase", pro_allowance: "Business Pro monthly credits", reward: "Reward", spend: "Promotion", refund: "Refund", adjustment: "Adjustment by RepGet" },
  },
  analytics: {
    title: "Visibility analytics",
    subtitle: "Understand how your profile is discovered and how people engage with your business.",
    days: "{count} days",
    pro: "Pro",
    views: "Profile views",
    clicks: "Website clicks",
    upvotes: "Upvotes",
    followers: "New followers",
    vsPrevious: "{change} vs previous period",
    noActivity: "No activity recorded yet",
    viewsOverTime: "Profile views over time",
    engagement: "Engagement",
    unlock: "Unlock advanced analytics",
    topContent: "Top-performing content",
    postCol: "Post",
    upvotesCol: "Upvotes",
    view: "View",
    noPosts: "No posts yet.",
    notice: "Views count visits to your public profile by people other than you; clicks count visits to your website from your Network profile. No visitor is identified, and these numbers do not promise traffic or rankings.",
  },
  link: {
    title: "Your website link",
    subtitle: "Make your website link on your Network profile dofollow.",
    viewProfile: "View your profile",
    stateTitle: "Website link",
    noWebsite: "Add a website to your profile first.",
    boostTitle: "Turn on the dofollow link",
    boostIntro: "Free with the badge, or 4,99 € without the badge.",
    freeTitle: "Free · Add the RepGet Network badge to your website",
    freeBody: "Invite your visitors to discover your Network profile. Choose a light or dark badge, copy its code and place it on your homepage.",
    copyHint: "Click either badge to copy its HTML code.",
    copied: "Badge code copied",
    weekly: "We check your website every week; while the badge is there, your link is dofollow.",
    or: "OR",
    paidTitle: "Dofollow without the badge",
    perYear: "/ year",
    paidBody: "Renews every year by card; cancel any time. With PayPal you pay one year, without renewal.",
    activateYear: "Activate for €4.99",
    foreverTitle: "Dofollow forever",
    foreverBody: "One payment of €24.99, no renewal.",
    activateForever: "Activate forever",
    active: "Dofollow active",
    includedPlan: "Your paid RepGet plan already makes this link dofollow.",
    disclaimer: "RepGet may turn every Network link to nofollow at any time to follow search engine guidelines.",
    miniTitle: "Turn on the dofollow link",
    miniBody: "Free with the badge, or 4,99 € without the badge.",
    miniCta: "Boost your website link",
  },
  showcase: {
    title: "Products & services showcase",
    subtitle: "Three rich product or service cards on your public profile.",
    needsPro: "The showcase is a Business Pro feature. Upgrade to Pro to add it.",
    eyebrow: "ONE-TIME PROFILE UPGRADE",
    heading: "Make your best work impossible to miss.",
    body: "Publish three rich, clickable product or service cards on your public profile.",
    oneTime: "One payment. No subscription.",
    features: [
      "Three placements on your public profile",
      "Your own images, titles and descriptions",
      "Edit or replace your three items anytime",
      "Direct links to your website, marked as sponsored",
    ],
    unlock: "Unlock the showcase",
    slot: "Placement {position} of 3",
    itemTitle: "Title",
    itemDescription: "Description",
    itemUrl: "Link (optional)",
    itemImage: "Image address (optional, https://)",
    save: "Save",
    remove: "Remove",
    saved: "Saved",
    errors: {
      position: "Choose a placement from 1 to 3.",
      title: "Enter a title of up to 80 characters.",
      description: "The description can be up to 240 characters.",
      url: "Enter a web address like https://example.com.",
      image: "The image must be an https:// address.",
    },
    publicTitle: "Products & services",
    viewOffer: "View offer",
  },
  profile: { contactTitle: "Contact", email: "Email", phone: "Phone", contactPage: "Contact page", booking: "Book an appointment", promote: "Promote" },
};

export const NETWORK_PAY_COPY: Record<Locale, NetworkPayCopy> = {
  en,
  es: NETWORK_PAY_ES,
  fr: NETWORK_PAY_FR,
  it: NETWORK_PAY_IT,
  de: NETWORK_PAY_DE,
  ro: NETWORK_PAY_RO,
};
