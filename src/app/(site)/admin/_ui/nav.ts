import {
  Activity,
  Award,
  BadgeCheck,
  Banknote,
  Building2,
  ChartLine,
  ChartNoAxesCombined,
  Clapperboard,
  Coins,
  FileText,
  Gauge,
  Gift,
  Globe,
  Handshake,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  Mail,
  Megaphone,
  MessageSquare,
  Network,
  Newspaper,
  PackageCheck,
  PanelsTopLeft,
  Quote,
  Receipt,
  Rocket,
  ScrollText,
  Send,
  Share2,
  Sparkles,
  ShieldAlert,
  TicketCheck,
  TicketPercent,
  UserCheck,
  Wrench,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Every admin destination, grouped as the sidebar shows them.
 *
 * ONE definition for the sidebar, the mobile drawer, the Ctrl/Cmd+K palette
 * and the breadcrumbs, so a page can never be reachable from one and missing
 * from another. Network Operations has its own entry: it used to be reachable
 * only through a link on the Partner Network page.
 */

/**
 * The sidebar preference cookie. Here, in a plain module, so the server layout
 * reads the real string - imported from the "use client" shell it would be a
 * client reference, and the saved width would never be applied.
 */
export const SIDEBAR_COOKIE = "admin_sidebar";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Words the palette also matches, beyond the label. */
  keywords?: string[];
  /** One line for the palette. */
  description: string;
};

export type AdminNavGroup = { label: string; items: AdminNavItem[] };

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        href: "/admin",
        label: "Overview",
        icon: LayoutDashboard,
        keywords: ["dashboard", "home", "attention", "stats"],
        description: "Platform summary and what needs attention",
      },
      {
        href: "/admin/analytics",
        label: "Site analytics",
        icon: ChartLine,
        keywords: ["google analytics", "ga4", "traffic", "visitors", "visits", "pageviews"],
        description: "Visits to repget.com from Google Analytics",
      },
      {
        href: "/admin/spending",
        label: "Spending",
        icon: Banknote,
        keywords: ["costs", "limits", "budget", "anthropic", "openai", "dataforseo", "lower-cost"],
        description: "What each service costs, limits, and lower-cost articles",
      },
    ],
  },
  {
    label: "Customers",
    items: [
      {
        href: "/admin/organizations",
        label: "Organizations",
        icon: Building2,
        keywords: ["workspaces", "agency", "customers", "accounts"],
        description: "Workspaces, plans and agency access",
      },
      {
        href: "/admin/websites",
        label: "Websites",
        icon: Globe,
        keywords: ["sites", "domains"],
        description: "Every customer website",
      },
      {
        href: "/admin/users",
        label: "Users",
        icon: Users,
        keywords: ["people", "accounts", "members"],
        description: "People with an account",
      },
      {
        // Owner, 2026-11-26: "I have to check the activities of the new customers in real time."
        href: "/admin/customer-activity",
        label: "Customer activity",
        icon: Activity,
        keywords: ["live", "feed", "timeline", "trial", "new customers", "signups", "stuck", "attention", "real time"],
        description: "Live feed of what customers do, their timelines, and trials that need attention",
      },
      {
        href: "/admin/feedback",
        label: "Feedback",
        icon: MessageSquare,
        keywords: ["ideas", "problems", "bugs", "suggestions", "improvements", "requests", "replies"],
        description: "Ideas and problems sent by customers and visitors",
      },
      {
        // 19 Dec 2026 ticket: chosen businesses get Grow free for a period (docs/points.md).
        href: "/admin/free-grow",
        label: "Free Grow",
        icon: TicketCheck,
        keywords: ["points", "gift", "grant", "give", "period", "weeks", "network", "free"],
        description: "Give a business Grow for free, the points, and their monthly limit",
      },
      {
        href: "/admin/free-plan",
        label: "Free plan launch",
        icon: Rocket,
        keywords: ["free", "launch", "cap", "signups", "conversion", "upgrade", "ai cost", "spend", "observation"],
        description: "Free signups against the cap, milestones, upgrades and AI cost",
      },
      {
        href: "/admin/onboarding-help",
        label: "Onboarding help",
        icon: LifeBuoy,
        keywords: ["crisp", "welcome", "chat", "support", "onboarding", "proactive", "dismissed", "answered"],
        description: "The Crisp onboarding welcome: welcomed, opened, dismissed, answered, setup completed",
      },
      {
        href: "/admin/earn-credits",
        label: "Earn Credits",
        icon: Gift,
        keywords: ["rewards", "story", "post", "tutorial", "claims", "referral"],
        description: "Stories, posts, tutorials and ideas customers sent for credits",
      },
      {
        href: "/admin/website-projects",
        label: "Website projects",
        icon: PanelsTopLeft,
        keywords: ["website", "redesign", "build", "quote", "service", "order", "fulfil"],
        description: "Website builds and redesigns: quote, price and deliver",
      },
      {
        href: "/admin/opportunities",
        label: "Website opportunities",
        icon: Sparkles,
        keywords: ["website improvements", "screenshots", "upsell", "findings", "before after", "funnel"],
        description: "Website improvements RepGet found for customers: previews, switches, prices and the funnel",
      },
      {
        href: "/admin/service-orders",
        label: "Service orders",
        icon: PackageCheck,
        keywords: ["add-ons", "citations", "orders", "deliver", "fulfil", "services"],
        description: "Services customers bought with credits, to deliver by hand",
      },
      {
        href: "/admin/email-broadcasts",
        label: "Email broadcasts",
        icon: Send,
        keywords: ["newsletter", "bulk email", "campaign", "announcement", "all users", "marketing"],
        description: "Write one email and send it to all registered users",
      },
    ],
  },
  {
    label: "Content",
    items: [
      {
        href: "/admin/articles",
        label: "Articles",
        icon: FileText,
        keywords: ["posts", "drafts", "published", "failed"],
        description: "Customer articles across all websites",
      },
      {
        href: "/admin/content-performance",
        label: "Content performance",
        icon: Gauge,
        keywords: ["research", "models", "cost", "generation", "pilot"],
        description: "Article research rollout, model costs and review findings",
      },
      {
        href: "/admin/network",
        label: "Partner Network",
        icon: Network,
        keywords: ["backlinks", "review", "placements", "missing links", "credits"],
        description: "Review queue, placements and missing links",
      },
      {
        href: "/admin/growth-club",
        label: "Growth Club",
        icon: Users,
        keywords: ["network", "profiles", "nofollow", "dofollow", "posts", "reports", "messages", "explore", "discover"],
        description: "The public Network: profiles, the nofollow switch, reported posts and messages",
      },
      {
        href: "/admin/impact",
        label: "Impact",
        icon: ChartNoAxesCombined,
        keywords: ["repget impact", "reports", "campaigns", "projects", "hashtag", "youtube", "hora"],
        description: "Every Impact project, its public report and the switch",
      },
      {
        href: "/admin/blog",
        label: "Blog",
        icon: Newspaper,
        keywords: ["repget blog", "posts", "categories", "featured placements", "sponsored", "get featured", "blog profiles"],
        description: "RepGet's own public blog",
      },
      {
        href: "/admin/testimonials",
        label: "Testimonials",
        icon: Quote,
        keywords: ["reviews", "quotes", "feedback", "customers", "homepage"],
        description: "The homepage's testimonial cards",
      },
      {
        href: "/admin/success-stories",
        label: "Success stories",
        icon: Award,
        keywords: ["customer stories", "case studies", "brands", "homepage", "discover", "image studio"],
        description: "The customer stories after Image Studio's, on the homepage, /success-stories and /discover",
      },
      {
        // Client, 2026-12-19: "section already trusted ... insert banners from the network".
        href: "/admin/trusted-logos",
        label: "Trusted logos",
        icon: BadgeCheck,
        keywords: ["homepage", "logos", "already trusted", "network", "businesses", "brands", "banners"],
        description: "The Network businesses shown under the homepage's hero",
      },
      {
        href: "/admin/banner",
        label: "Site banner",
        icon: Megaphone,
        keywords: ["promo", "promotion", "offer", "holiday", "black friday", "countdown", "announcement", "top bar"],
        description: "The offer bar with a countdown above the public site's header",
      },
      {
        // Client, 2026-11-19: what the AI hook clips are and what they cost.
        href: "/admin/ai-clips",
        label: "AI clips",
        icon: Clapperboard,
        keywords: ["veo", "gemini", "ai video", "hook clips", "viral", "spend", "cost"],
        description: "RepGet's AI-made hook clips for viral videos and what they cost",
      },
      {
        // Owner, 2026-11-27: "how much we spend ... to keep only the true value tools".
        href: "/admin/free-tools",
        label: "Free tools",
        icon: Wrench,
        keywords: ["tools", "blog writer", "social post generator", "usage", "ai cost", "spend", "cap", "signups", "switch", "off"],
        description: "Each free tool's uses, AI cost and sign-ups, with an on/off switch and a daily AI cap",
      },
    ],
  },
  {
    /*
      The cash affiliate program (lib/partners). Named "Affiliate partners" so
      it is never confused with the Partner Network (backlinks) above.
    */
    label: "Affiliate partners",
    items: [
      {
        href: "/admin/partners",
        label: "Affiliate program",
        icon: Handshake,
        keywords: ["affiliates", "partners", "switches", "stripe connect", "commission"],
        description: "Program switches, readiness and what needs attention",
      },
      {
        href: "/admin/partners/applications",
        label: "Partner applications",
        icon: Inbox,
        keywords: ["apply", "approve", "reject", "affiliates"],
        description: "Review applications to the affiliate program",
      },
      {
        href: "/admin/partners/partners",
        label: "Partners",
        icon: UserCheck,
        keywords: ["affiliates", "suspend", "hold", "referral code"],
        description: "Approved affiliate partners",
      },
      {
        href: "/admin/partners/attribution",
        label: "Partner referrals",
        icon: Link2,
        keywords: ["attribution", "affiliates", "conflict", "disqualify"],
        description: "Which partner each customer is attributed to",
      },
      {
        href: "/admin/partners/commissions",
        label: "Partner commissions",
        icon: Coins,
        keywords: ["affiliates", "approve", "reject", "adjust", "earnings"],
        description: "Commission investigation, holds and adjustments",
      },
      {
        href: "/admin/partners/payouts",
        label: "Partner payouts",
        icon: Banknote,
        keywords: ["settlements", "stripe connect", "transfers", "reconcile", "affiliates"],
        description: "Monthly settlements: preview, run, retry and reconcile",
      },
      {
        href: "/admin/partners/reviews",
        label: "Partner review cases",
        icon: ShieldAlert,
        keywords: ["fraud", "affiliates", "disputes", "discrepancies"],
        description: "Fraud signals, conflicts and discrepancies to decide",
      },
      {
        href: "/admin/partners/coupons",
        label: "Partner coupons",
        icon: TicketPercent,
        keywords: ["campaigns", "promotion codes", "affiliates", "discount"],
        description: "Coupons and campaigns assigned to partners",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        href: "/admin/network/operations",
        label: "Network Operations",
        icon: Gauge,
        keywords: ["freeze", "drain", "deliveries", "managed review", "authority", "valuation"],
        description: "Publication freeze, review gate and deliveries",
      },
      {
        href: "/admin/credits",
        label: "Credits",
        icon: Coins,
        keywords: ["prices", "credit prices", "daily credits", "free credits", "wallet", "spend"],
        description: "What actions cost in credits, and the free daily credits",
      },
      {
        href: "/admin/emails",
        label: "Emails",
        icon: Mail,
        keywords: ["lifecycle", "welcome", "reminders", "weekly summary", "unsubscribe", "kill switch", "resend"],
        description: "The automatic customer emails: on/off, and what they sent",
      },
      {
        href: "/admin/monthly-banners",
        label: "Monthly banners",
        icon: Megaphone,
        keywords: ["banner", "monthly", "social picture", "keep customers", "email"],
        description: "A free banner for each website once a month, and its email: on/off, preview, test",
      },
      {
        // Ticket 2026-11-24: customers no longer see these problems, so the team must.
        href: "/admin/social-posting",
        label: "Social posting",
        icon: Share2,
        keywords: ["paused", "bundle.social", "failed posts", "videos", "accounts", "publishing"],
        description: "Automatic social posting paused or refused by the provider",
      },
      {
        href: "/admin/payments",
        label: "Payments",
        icon: Receipt,
        keywords: ["refunds", "invoices", "billing", "stripe", "paypal"],
        description: "Payments and refunds",
      },
      {
        href: "/admin/activity",
        label: "Activity",
        icon: ScrollText,
        keywords: ["audit", "log", "history"],
        description: "The administrator audit log",
      },
    ],
  },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV.flatMap((group) => group.items);

/**
 * The nav item a path belongs to: the LONGEST matching href, so
 * /admin/network/operations lights Network Operations, not Partner Network,
 * and /admin/network/<article> lights Partner Network. /admin matches only
 * itself - every path starts with it.
 */
export function activeNavItem(pathname: string): AdminNavItem | null {
  let best: AdminNavItem | null = null;
  for (const item of ADMIN_NAV_ITEMS) {
    const matches =
      item.href === "/admin"
        ? pathname === "/admin"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (!best || item.href.length > best.href.length)) best = item;
  }
  return best;
}

/** Labels for the detail segments under a section, for the breadcrumb trail. */
const DETAIL_LABELS: { pattern: RegExp; label: string }[] = [
  { pattern: /^\/admin\/articles\/[^/]+$/, label: "Article" },
  { pattern: /^\/admin\/network\/(?!operations$)[^/]+$/, label: "Review" },
  { pattern: /^\/admin\/blog\/new$/, label: "New post" },
  { pattern: /^\/admin\/blog\/sponsorships$/, label: "Featured placements" },
  { pattern: /^\/admin\/blog\/images$/, label: "Images" },
  { pattern: /^\/admin\/blog\/autopilot$/, label: "Autopilot" },
  { pattern: /^\/admin\/blog\/comments$/, label: "Comments" },
  { pattern: /^\/admin\/blog\/profiles$/, label: "Blog profiles" },
  { pattern: /^\/admin\/blog\/rewrite$/, label: "Rewrite posts" },
  { pattern: /^\/admin\/blog\/rewrite\/[^/]+$/, label: "Rewrite preview" },
  { pattern: /^\/admin\/blog\/made-with$/, label: "RepGet's own website" },
  { pattern: /^\/admin\/blog\/made-with\/[^/]+$/, label: "Preview" },
  { pattern: /^\/admin\/blog\/[^/]+$/, label: "Edit post" },
  { pattern: /^\/admin\/testimonials\/new$/, label: "New testimonial" },
  { pattern: /^\/admin\/testimonials\/[^/]+$/, label: "Edit testimonial" },
  { pattern: /^\/admin\/feedback\/[^/]+$/, label: "Message" },
  { pattern: /^\/admin\/partners\/partners\/[^/]+$/, label: "Partner" },
];

export type Crumb = { href: string; label: string; current: boolean };

/** Admin > Section > (detail), the current page last. */
export function adminCrumbs(pathname: string): Crumb[] {
  const crumbs: Crumb[] = [{ href: "/admin", label: "Admin", current: pathname === "/admin" }];
  const item = activeNavItem(pathname);
  if (item && item.href !== "/admin") {
    crumbs.push({ href: item.href, label: item.label, current: pathname === item.href });
  }
  const detail = DETAIL_LABELS.find((entry) => entry.pattern.test(pathname));
  if (detail && (!item || pathname !== item.href)) {
    crumbs.push({ href: pathname, label: detail.label, current: true });
  }
  if (pathname === "/admin") crumbs[0] = { href: "/admin", label: "Overview", current: true };
  return crumbs;
}
