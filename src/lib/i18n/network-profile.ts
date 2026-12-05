import type { CompletionKey } from "@/lib/club/completion-rules";
import type { ShowcaseIcon } from "@/lib/club/pay-config";
import type { SocialKey } from "@/lib/club/socials";
import type { Locale } from "@/lib/i18n/config";

import { PROFILE_DE, PROFILE_ES, PROFILE_FR, PROFILE_IT, PROFILE_RO } from "./network-profile-translations";

/**
 * The Network profile's words (repget-network-rewards-edition.html:
 * profilePage, the profile modals, explorePage's cards) in the six
 * languages, formal address like the rest of the site. Templates use
 * {placeholders} filled by lib/i18n/format.ts format();
 * network-profile.test.ts checks every language has every string with the
 * English placeholders.
 */

export type ProfileCopy = {
  tabs: { overview: string; posts: string; services: string; achievements: string; feedback: string; insights: string };
  header: {
    upvote: string;
    upvotes: string;
    upvoteAria: string;
    removeUpvoteAria: string;
    ownUpvote: string;
    upvoted: string;
    upvoteRemoved: string;
    views: string;
    viewsTitle: string;
    comment: string;
    comments: string;
    commentsTitle: string;
    contact: string;
    share: string;
    promote: string;
    save: string;
    saved: string;
    editCover: string;
    editLogo: string;
    pro: string;
    yourProfile: string;
    followingToast: string;
    unfollowedToast: string;
    spotlightPaid: string;
    spotlightBadge: string;
    postOne: string;
  };
  fallback: { bio: string; cardBio: string; about: string; country: string };
  type: { website: string; business: string };
  about: { edit: string };
  activity: { allPosts: string; noPostsTitle: string; noPostsFollow: string; noPostsTab: string; createPost: string };
  achievements: { yours: string; earned: string; unlocked: string; none: string; dashboard: string };
  insights: { title: string; full: string; views: string; clicks: string; followers: string; upvotes: string };
  rp: { yours: string; theirs: string; viewProgress: string; viewLevel: string; level: string; achievements: string };
  completion: { title: string; count: string; checks: Record<CompletionKey, string>; reward: string; earned: string; edit: string; aria: string };
  connections: { followers: string; following: string; empty: string; viewFollowers: string; loading: string };
  contact: {
    title: string;
    edit: string;
    info: string;
    email: string;
    website: string;
    phone: string;
    page: string;
    booking: string;
    notProvided: string;
    addEmail: string;
    sendMessage: string;
    modalTitle: string;
    send: string;
    editContact: string;
    editTitle: string;
    publicEmail: string;
    publicPhone: string;
    pageUrl: string;
    note: string;
    save: string;
    saved: string;
    errors: { email: string; phone: string; contact_url: string; booking_url: string };
  };
  socials: {
    title: string;
    edit: string;
    emptyOwn: string;
    empty: string;
    modalTitle: string;
    sub: string;
    note: string;
    save: string;
    saved: string;
    invalid: string;
    profileAria: string;
  };
  image: {
    logoTitle: string;
    coverTitle: string;
    chooseLogo: string;
    chooseCover: string;
    logoHint: string;
    coverHint: string;
    status: string;
    ready: string;
    bad: string;
    unreadable: string;
    reset: string;
    save: string;
    saved: string;
    coverAlt: string;
    preview: string;
    errors: { storage: string; type: string; size: string; read: string };
  };
  feedback: {
    title: string;
    viewAll: string;
    placeholder: string;
    aria: string;
    hint: string;
    post: string;
    ownerNote: string;
    ownError: string;
    empty: string;
    removed: string;
    upvote: string;
    ownVote: string;
    reply: string;
    replyPlaceholder: string;
    replyAria: string;
    cancel: string;
    replyPublished: string;
    published: string;
    deleted: string;
    deleteAria: string;
    report: string;
    reported: string;
    viewProfileAria: string;
    errors: { no_profile: string; hidden: string; not_found: string; own: string; parent: string; empty: string; too_long: string; rate: string };
  };
  showcase: {
    featured: string;
    all: string;
    seeAll: string;
    premium: string;
    lockTitle: string;
    lockBody: string;
    oneTime: string;
    unlock: string;
    preview: string;
    previewCard: string;
    active: string;
    add: string;
    slotTitle: string;
    slot: string;
    editAria: string;
    removeAria: string;
    viewOffer: string;
    discover: string;
    yourService: string;
    none: string;
    sponsored: string;
    checkout: {
      title: string;
      eyebrow: string;
      heading: string;
      body: string;
      payOnce: string;
      features: string[];
      note: string;
      cancel: string;
      activate: string;
      paypal: string;
      soon: string;
      paid: string;
    };
    modal: {
      addTitle: string;
      editTitle: string;
      sub: string;
      imageLabel: string;
      imageHint: string;
      placeholderTitle: string;
      recommended: string;
      useDefault: string;
      name: string;
      namePh: string;
      desc: string;
      descPh: string;
      url: string;
      urlPh: string;
      style: string;
      styles: Record<ShowcaseIcon, string>;
      notice: string;
      add: string;
      save: string;
      added: string;
      saved: string;
    };
    remove: { title: string; body: string; confirm: string; done: string };
    details: { noLink: string; viewProfile: string; contact: string; edit: string };
    errors: { title: string; description: string; url: string; image: string; position: string; locked: string; full: string };
  };
  notFound: { title: string; body: string; explore: string };
  explore: {
    profilesOne: string;
    profilesMany: string;
    noneTitle: string;
    noneBody: string;
    clearFilters: string;
    saveProfile: string;
    viewFollowers: string;
  };
  edit: {
    modalTitle: string;
    modalSub: string;
    name: string;
    namePh: string;
    handlePh: string;
    handleHint: string;
    category: string;
    categoryPh: string;
    country: string;
    countryPh: string;
    website: string;
    websitePh: string;
    publicEmail: string;
    publicEmailHint: string;
    emailPh: string;
    tagline: string;
    taglinePh: string;
    about: string;
    aboutPh: string;
    links: string;
    linksPh: string;
    linksHint: string;
    logoNote: string;
    errors: {
      required: string;
      description: string;
      handle_format: string;
      handle_taken: string;
      website: string;
      email: string;
      links_format: string;
      links_limit: string;
      name: string;
      logo: string;
      not_found: string;
    };
  };
  common: { close: string; cancel: string; generic: string; signin: string; working: string };
};

const en: ProfileCopy = {
  tabs: { overview: "Overview", posts: "Posts", services: "Products & services", achievements: "Achievements", feedback: "Feedback", insights: "Insights" },
  header: {
    upvote: "Upvote",
    upvotes: "Upvotes",
    upvoteAria: "Upvote {name}",
    removeUpvoteAria: "Remove upvote from {name}",
    ownUpvote: "You cannot upvote your own profile",
    upvoted: "Profile upvoted",
    upvoteRemoved: "Profile upvote removed",
    views: "Views",
    viewsTitle: "Profile visits",
    comment: "Comment",
    comments: "Comments",
    commentsTitle: "View and leave feedback",
    contact: "Contact",
    share: "Share",
    promote: "Promote",
    save: "Save profile",
    saved: "Saved",
    editCover: "Edit cover photo",
    editLogo: "Edit profile logo",
    pro: "PRO",
    yourProfile: "Your profile",
    followingToast: "Following {name}",
    unfollowedToast: "Unfollowed {name}",
    spotlightPaid: "Paid link spotlight",
    spotlightBadge: "Network badge link spotlight",
    postOne: "post",
  },
  fallback: { bio: "A new member of the Network.", cardBio: "New member of the Network.", about: "This member has not added a bio yet.", country: "Worldwide" },
  type: { website: "Website", business: "Business" },
  about: { edit: "Edit" },
  activity: {
    allPosts: "All posts",
    noPostsTitle: "No posts yet",
    noPostsFollow: "Follow this profile to see future activity.",
    noPostsTab: "New posts from this profile will appear here.",
    createPost: "Create a post",
  },
  achievements: { yours: "Your achievements", earned: "Earned achievements", unlocked: "{count} unlocked", none: "No achievements unlocked yet.", dashboard: "View reputation dashboard" },
  insights: { title: "Profile performance", full: "Full analytics", views: "Profile views", clicks: "Website clicks", followers: "Followers", upvotes: "Profile upvotes" },
  rp: { yours: "Your reputation", theirs: "Reputation", viewProgress: "View progress", viewLevel: "View level", level: "Level {number} · {name}", achievements: "{count} achievements unlocked" },
  completion: {
    title: "Complete your profile",
    count: "{done} of {total} profile details added",
    checks: {
      name: "Name & handle",
      category: "Category",
      country: "Country",
      description: "Short description",
      about: "About",
      logo: "Profile image",
      cover: "Cover image",
      email: "Contact email",
      socials: "Social profiles",
      website: "Website or contact page",
    },
    reward: "+50 Reputation for completing essential details",
    earned: "Core profile reward earned",
    edit: "Edit profile",
    aria: "Profile completion",
  },
  connections: { followers: "Followers", following: "Following", empty: "No members in this list yet.", viewFollowers: "View followers", loading: "Loading…" },
  contact: {
    title: "Contact",
    edit: "Edit",
    info: "Contact info",
    email: "Email",
    website: "Website",
    phone: "Phone",
    page: "Contact page",
    booking: "Book an appointment",
    notProvided: "Not provided",
    addEmail: "Add email",
    sendMessage: "Send a message",
    modalTitle: "Contact {name}",
    send: "Send message",
    editContact: "Edit contact",
    editTitle: "Edit contact details",
    publicEmail: "Public email",
    publicPhone: "Public phone",
    pageUrl: "Contact page URL",
    note: "Only enter contact information you want to make public. Leave fields blank to hide them.",
    save: "Save contact details",
    saved: "Contact details saved",
    errors: {
      email: "Enter a valid email address.",
      phone: "Enter a valid phone number.",
      contact_url: "Enter a valid contact page URL.",
      booking_url: "Enter a valid booking page URL.",
    },
  },
  socials: {
    title: "Socials",
    edit: "Edit",
    emptyOwn: "Add your social media profiles.",
    empty: "No social profiles added yet.",
    modalTitle: "Edit social profiles",
    sub: "Connect your public social accounts.",
    note: "Only links you enter will appear on your profile.",
    save: "Save social profiles",
    saved: "Social profiles updated",
    invalid: "Enter a valid {label} profile URL.",
    profileAria: "{label} profile",
  },
  image: {
    logoTitle: "Edit profile logo",
    coverTitle: "Edit cover image",
    chooseLogo: "Choose logo",
    chooseCover: "Choose cover image",
    logoHint: "Square image recommended. JPG, PNG or WebP, up to 10 MB.",
    coverHint: "Wide image recommended. JPG, PNG or WebP, up to 10 MB.",
    status: "Preview and save your new image.",
    ready: "Ready to save · {size} KB optimized image",
    bad: "Choose a supported image under 10 MB.",
    unreadable: "This image could not be opened. Try another file.",
    reset: "Reset to default",
    save: "Save image",
    saved: "Image saved",
    coverAlt: "{name} cover",
    preview: "Image preview",
    errors: {
      storage: "Image uploads are not available yet. Please try again later.",
      type: "Use a JPG, PNG or WebP image.",
      size: "Choose an image under 10 MB.",
      read: "This image could not be opened. Try another file.",
    },
  },
  feedback: {
    title: "Feedback",
    viewAll: "View all feedback",
    placeholder: "Share your feedback about {name}…",
    aria: "Your feedback",
    hint: "Keep feedback constructive and relevant.",
    post: "Post feedback",
    ownerNote: "Feedback from other Network members. Upvote or reply to join the conversation.",
    ownError: "Leave feedback on another member's profile, or reply to feedback on your own.",
    empty: "No feedback yet. Start a conversation with this member.",
    removed: "Comment removed",
    upvote: "Upvote",
    ownVote: "You cannot upvote your own feedback",
    reply: "Reply",
    replyPlaceholder: "Reply to {name}…",
    replyAria: "Write a feedback reply",
    cancel: "Cancel",
    replyPublished: "Reply published",
    published: "Feedback published",
    deleted: "Feedback removed",
    deleteAria: "Delete your feedback",
    report: "Report",
    reported: "Reported. Thank you.",
    viewProfileAria: "View {name} profile",
    errors: {
      no_profile: "Add a website to get your Network profile first.",
      hidden: "Your profile is hidden. Show it to leave feedback.",
      not_found: "This profile is not available.",
      own: "Leave feedback on another member's profile, or reply to feedback on your own.",
      parent: "This comment is no longer available.",
      empty: "Write between 1 and 1200 characters.",
      too_long: "Write between 1 and 1200 characters.",
      rate: "You have reached today's feedback limit. Try again tomorrow.",
    },
  },
  showcase: {
    featured: "Featured services",
    all: "Products & services",
    seeAll: "See all",
    premium: "Premium placement",
    lockTitle: "Give your best work the spotlight.",
    lockBody: "Showcase up to three products or services with beautiful images, descriptions and direct links.",
    oneTime: "One-time purchase · No renewal",
    unlock: "Unlock showcase",
    preview: "Your private preview · Not visible to visitors",
    previewCard: "Showcase preview",
    active: "Active · {count}/3",
    add: "Add",
    slotTitle: "Add a product or service",
    slot: "Placement {number} of 3",
    editAria: "Edit service",
    removeAria: "Remove service",
    viewOffer: "View offer",
    discover: "Discover more",
    yourService: "Your service",
    none: "No products or services added yet.",
    sponsored: "Sponsored",
    checkout: {
      title: "Unlock your product & service showcase",
      eyebrow: "ONE-TIME PROFILE UPGRADE",
      heading: "Make your best work impossible to miss.",
      body: "Publish three rich, clickable product or service cards on your public profile.",
      payOnce: "One payment. No subscription.",
      features: [
        "Three permanent placements on your profile",
        "Upload your own images, titles and descriptions",
        "Edit or replace your three items anytime",
        "Direct sponsored links to your website",
      ],
      note: "This unlock is separate from the Network Pro subscription and the website link spotlight.",
      cancel: "Cancel",
      activate: "Activate for {price}",
      paypal: "Pay with PayPal",
      soon: "Online payment for this option opens soon.",
      paid: "Thank you. Your showcase is being activated.",
    },
    modal: {
      addTitle: "Add a product or service",
      editTitle: "Edit featured service",
      sub: "Show customers what makes your work special.",
      imageLabel: "Cover image",
      imageHint: "Optional · JPG, PNG or WebP up to 10 MB. Optimized for the showcase.",
      placeholderTitle: "Add a compelling image",
      recommended: "Recommended 1200 × 750",
      useDefault: "Use default artwork instead",
      name: "Product or service name",
      namePh: "e.g. Brand photography",
      desc: "Short description",
      descPh: "Explain what you offer.",
      url: "Destination link",
      urlPh: "https://yourwebsite.com/product",
      style: "Artwork style",
      styles: {
        box: "Box",
        image: "Image",
        sparkle: "Sparkle",
        briefcase: "Briefcase",
        globe: "Globe",
        file: "File",
        video: "Video",
        chart: "Chart",
        users: "People",
        link: "Link",
      },
      notice: "Three placements per profile. Your showcase is a paid visibility feature; outbound links are marked sponsored.",
      add: "Add service",
      save: "Save service",
      added: "Service added",
      saved: "Service saved",
    },
    remove: { title: "Remove showcase item?", body: "This item will no longer appear on your profile.", confirm: "Remove", done: "Showcase item removed" },
    details: {
      noLink: "This offer has no external destination link yet. Contact the member for more information.",
      viewProfile: "View profile",
      contact: "Contact {name}",
      edit: "Edit offer",
    },
    errors: {
      title: "Enter a name of up to 80 characters.",
      description: "The description can be up to 400 characters.",
      url: "Enter a web address like https://example.com.",
      image: "This image could not be used. Try another file.",
      position: "Choose a placement from 1 to 3.",
      locked: "Unlock the showcase first.",
      full: "All three showcase placements are in use. Edit or remove an existing item.",
    },
  },
  notFound: { title: "Profile not found", body: "This profile does not exist or is no longer public.", explore: "Explore Network" },
  explore: {
    profilesOne: "profile found",
    profilesMany: "profiles found",
    noneTitle: "No profiles match",
    noneBody: "Try different filters or a shorter search.",
    clearFilters: "Clear filters",
    saveProfile: "Save profile",
    viewFollowers: "View followers",
  },
  edit: {
    modalTitle: "Edit your profile",
    modalSub: "Update your public presence.",
    name: "Display name",
    namePh: "Your business or personal name",
    handlePh: "yourname",
    handleHint: "Your public URL will be repget.com/@{handle}. Use letters, numbers and hyphens.",
    category: "Category",
    categoryPh: "e.g. Photography & Film",
    country: "Country / location",
    countryPh: "Start typing a country...",
    website: "Website (optional)",
    websitePh: "https://yourwebsite.com",
    publicEmail: "Public contact email",
    publicEmailHint: "Optional. Displayed in Contact on your public profile.",
    emailPh: "hello@yourwebsite.com",
    tagline: "Short description",
    taglinePh: "Describe what you do in one sentence",
    about: "About you or your business",
    aboutPh: "Introduce yourself and what you are building.",
    links: "Other website links",
    linksPh: "Instagram | https://instagram.com/yourname\nPortfolio | https://yourwebsite.com/work",
    linksHint: "One link per line: Label | https://… Free profiles have 4 links, Pro profiles 8 (the website counts as one).",
    logoNote: "Change your logo and cover with the pencil buttons on your public profile.",
    errors: {
      required: "Enter a category and country.",
      description: "Add a short description.",
      handle_format: "Use a handle of 2–40 letters, numbers or hyphens.",
      handle_taken: "This handle is already taken.",
      website: "Please enter a valid website URL.",
      email: "Enter a valid contact email.",
      links_format: "Use Label | https://website.com for each additional link.",
      links_limit: "Your current plan allows {limit} profile links.",
      name: "Enter a name of at least 2 characters.",
      logo: "The logo must be an https:// address.",
      not_found: "This profile is not yours to edit.",
    },
  },
  common: { close: "Close", cancel: "Cancel", generic: "Something went wrong. Please try again.", signin: "Sign in to continue.", working: "Please wait…" },
};

export const PROFILE_COPY: Record<Locale, ProfileCopy> = { en, es: PROFILE_ES, fr: PROFILE_FR, it: PROFILE_IT, de: PROFILE_DE, ro: PROFILE_RO };
