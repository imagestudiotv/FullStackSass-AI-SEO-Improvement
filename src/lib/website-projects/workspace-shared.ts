import type { WebsiteProjectKind, WebsiteProjectStatus } from "./shared";

/**
 * The project workspace (Dec 8 ticket: repget-website-creation-v7.html and
 * repget-website-improvements-v3.html): a private conversation between the
 * customer and RepGet's website team, with the project's quote, approvals,
 * progress, files and stages in it. Plain values and types, shared by the
 * server, the admin screen and the customer screens (docs/website-projects.md).
 *
 * TWO TRACKS. A new website and a redesign follow the creation stages; an
 * improvement project the improvement stages. Both have six, by index 0-5,
 * so the stage is one small number on the project.
 *
 * ONE QUOTE PER PROJECT (client, 2026-12-08). The quote lives on the project
 * row (credit_cost, scope, quoted_at), so the payment and the top-up for a
 * shortfall (lib/credits/quote-topup.ts) read the same row as before. The team
 * may replace it until it is paid; each version is also a "quote" message in
 * the conversation, the older ones marked "replaced". Extra work after
 * payment is a new request.
 */

export type ProjectTrack = "creation" | "improvements";

export function trackOf(kind: WebsiteProjectKind | string): ProjectTrack {
  return kind === "improvements" ? "improvements" : "creation";
}

/** Stage indexes. 0 = request received, 1 = proposal, 2 = first paid stage, 5 = launched / completed. */
export const STAGE_COUNT = 6;
export const FIRST_STAGE = 0;
export const PROPOSAL_STAGE = 1;
/** Where a project lands when its quote is paid. */
export const PAID_STAGE = 2;
export const FINAL_STAGE = 5;

export function isStage(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= FIRST_STAGE && value <= FINAL_STAGE;
}

/** The stage names in English, as the mockups write them (the admin screen is English). */
export const STAGE_NAMES_EN: Record<ProjectTrack, readonly string[]> = {
  creation: ["Brief received", "Proposal", "Design", "Development", "Final review", "Launched"],
  improvements: ["Request received", "Proposal", "Approved scope", "Implementation", "Verification", "Completed"],
};

/** The status line shown beside a project (the mockups' statusNames). */
export const STATUS_NAMES_EN: Record<ProjectTrack, readonly string[]> = {
  creation: ["New request", "Awaiting proposal / payment", "Design", "Development", "Final review", "Launched"],
  improvements: ["Under review", "Awaiting approval / payment", "Scope approved", "In progress", "Verification", "Completed"],
};

/** What a project is about: the website type (creation) or the improvement focus (improvements). */
export const CREATION_TYPES = ["business", "store", "personal", "portfolio", "landing", "other"] as const;
export const IMPROVEMENT_FOCUS = ["performance", "technical", "experience", "seo", "conversion", "functionality", "review"] as const;
export type CreationType = (typeof CREATION_TYPES)[number];
export type ImprovementFocus = (typeof IMPROVEMENT_FOCUS)[number];
export type SiteType = CreationType | ImprovementFocus;

export const SITE_TYPE_NAMES_EN: Record<SiteType, string> = {
  business: "Business website",
  store: "Online store",
  personal: "Personal brand",
  portfolio: "Portfolio",
  landing: "Landing page",
  other: "Something unique",
  performance: "Speed & performance",
  technical: "Technical fixes",
  experience: "Design & mobile UX",
  seo: "SEO & visibility",
  conversion: "Conversion & enquiries",
  functionality: "Features & integrations",
  review: "General website review",
};

/** Whether a type fits a project's track (a creation type for a new site or a redesign, a focus for improvements). */
export function isSiteTypeFor(kind: WebsiteProjectKind, value: unknown): value is SiteType {
  if (typeof value !== "string") return false;
  return trackOf(kind) === "improvements"
    ? (IMPROVEMENT_FOCUS as readonly string[]).includes(value)
    : (CREATION_TYPES as readonly string[]).includes(value);
}

/** The project's default type when none was chosen: the first card of each mockup's "default" (typeOf). */
export function defaultSiteType(kind: WebsiteProjectKind): SiteType {
  return trackOf(kind) === "improvements" ? "review" : "business";
}

/** A concept template id: lower-case letters, digits and dashes (G2 owns the templates themselves). */
export const TEMPLATE_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

/* --------------------------------------------------------------- messages */

export const MESSAGE_KINDS = ["text", "file", "quote", "approval", "progress", "concept", "handover"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];
export type MessageAuthor = "client" | "team" | "system";

/** A quote message: the version on the project now ("open"), paid, or replaced by a newer one. */
export type QuoteMessageStatus = "open" | "paid" | "replaced";
/** An approval request: waiting for the customer, approved, or changes requested. */
export type ApprovalStatus = "pending" | "approved" | "revision";

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_TITLE_LENGTH = 160;

/* ------------------------------------------------------------------ files */

/** 10 MB a file (client, 2026-12-08). */
export const MAX_PROJECT_FILE_BYTES = 10 * 1024 * 1024;

/** Images, PDF, Word and ZIP, by MIME type, with the extensions each may carry. */
export const PROJECT_FILE_TYPES: Record<string, readonly string[]> = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/zip": ["zip"],
  "application/x-zip-compressed": ["zip"],
};

/** What the file picker accepts. */
export const PROJECT_FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.zip";

/** Files are deleted this long after the project ends (completed or declined). */
export const FILE_RETENTION_MONTHS = 6;

export type FileCheck = { ok: true; contentType: string; extension: string } | { ok: false; reason: "type" | "size" | "name" };

/**
 * Checks a file before it is uploaded: its type (and that its name's
 * extension matches it), its size, and a usable name. The server checks
 * again what actually arrived (finishProjectUpload).
 */
export function checkProjectFile(file: { name: string; type: string; size: number }): FileCheck {
  const name = file.name.trim();
  if (!name || name.length > 200 || /[\\/\u0000-\u001f]/.test(name)) return { ok: false, reason: "name" };
  const extension = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  // Some browsers send no type for .docx or .zip: the extension then decides.
  const type = file.type || Object.entries(PROJECT_FILE_TYPES).find(([, extensions]) => extensions.includes(extension))?.[0] || "";
  const allowed = PROJECT_FILE_TYPES[type];
  if (!allowed || !allowed.includes(extension)) return { ok: false, reason: "type" };
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_PROJECT_FILE_BYTES) return { ok: false, reason: "size" };
  return { ok: true, contentType: type, extension };
}

export function isImageType(contentType: string): boolean {
  return /^image\/(png|jpeg|webp|gif)$/.test(contentType);
}

/** Where a project file is served from, after the reader's access is checked (app/api/website-projects/files). */
export function projectFileHref(fileId: string, options: { inline?: boolean } = {}): string {
  return `/api/website-projects/files/${fileId}${options.inline ? "?inline=1" : ""}`;
}

/* ------------------------------------------------------------ read models */

export type ProjectFileView = {
  id: string;
  name: string;
  contentType: string;
  size: number;
  internal: boolean;
  author: MessageAuthor;
  createdAt: Date;
  /** Null once the retention job deleted it. */
  href: string | null;
  /** For pictures: the address an <img> can show inline. */
  previewHref: string | null;
};

export type ProjectMessageView = {
  id: string;
  author: MessageAuthor;
  /** The team member's or customer's display name. */
  authorName: string;
  kind: MessageKind;
  body: string | null;
  internal: boolean;
  title: string | null;
  details: string | null;
  credits: number | null;
  stage: number | null;
  status: string | null;
  response: string | null;
  respondedAt: Date | null;
  file: ProjectFileView | null;
  createdAt: Date;
};

export type ProjectSummary = {
  id: string;
  /** A short reference shown under the name ("WP-1A2B3C"). */
  reference: string;
  kind: WebsiteProjectKind;
  track: ProjectTrack;
  name: string;
  siteType: SiteType | null;
  conceptTemplate: string | null;
  domain: string | null;
  stage: number;
  status: WebsiteProjectStatus;
  assignee: string | null;
  creditCost: number | null;
  createdAt: Date;
  lastMessageAt: Date;
  /** Messages from the other side since this side last read the project. */
  unread: number;
};

export type ProjectDetail = ProjectSummary & {
  brief: string;
  requirements: string | null;
  existingUrl: string | null;
  finalUrl: string | null;
  contactName: string;
  contactEmail: string;
  scope: string | null;
  quoteTitle: string | null;
  /** The quote's version, for a top-up (lib/credits/quote-topup-shared.ts quoteRevisionOf). */
  quoteRevision: string | null;
  creditsPaid: number | null;
  paidAt: Date | null;
  completedAt: Date | null;
  declineReason: string | null;
  messages: ProjectMessageView[];
  files: ProjectFileView[];
};

/** The admin's view adds who the customer is. */
export type AdminProjectDetail = ProjectDetail & {
  organizationId: string;
  organizationName: string;
  accountEmail: string | null;
  /** What the workspace can spend now. */
  availableCredits: number;
};

export function projectReference(id: string): string {
  return `WP-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export type ActionOutcome<T = undefined> = ({ ok: true } & (T extends undefined ? unknown : { data: T })) | { ok: false; error: string };
