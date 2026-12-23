import type { ReportRow } from "./calc";
import type { ImpactApproval, ImpactBriefKind, ImpactBriefStage, ImpactChannel } from "./config";

/**
 * What the dashboard knows about a publication beyond the report's row
 * (docs/impact.md, "The dashboard"). Only for the project's own people and
 * administrators; publicRows (report.ts) takes these fields off again. Pure
 * types and rules, safe for the browser.
 */
export type ManageRow = ReportRow & {
  /** The row in impact_publications; null for a Network post nobody decided about yet. */
  recordId: string | null;
  /** A RepGet Network post: its numbers are counted by RepGet. */
  networkPostId: string | null;
  /** The project's own Network profile wrote it. */
  own: boolean;
  approval: ImpactApproval;
  /** "Include in public report", as its owner set it. */
  inReport: boolean;
  /** The evidence, shared with readers or not. */
  evidence: string | null;
  shareEvidence: boolean;
  /** impact_publications.id of the post it reposts. */
  originalId: string | null;
  /** An article the owner put first, also in the press handout. */
  featured: boolean;
  destinationUrl: string | null;
  trackedOn: string | null;
  language: string | null;
  workspaceClicks: number;
  reportClicks: number;
  /** When YouTube was last asked (ISO). */
  checkedAt: string | null;
  createdAt: string;
  /** A reader suggested it on the public report (ISO), and the address they left, if any (lib/impact/suggest.ts). */
  suggestedAt?: string | null;
  suggesterEmail?: string | null;
};

/** A reader's suggestion nobody decided about yet: in no number and not in the report. */
export const isSuggestion = (row: Pick<ManageRow, "approval" | "suggestedAt">): boolean => row.approval === "pending" && Boolean(row.suggestedAt);

/** In the public report: approved, and marked for it. */
export const isPublicRow = (row: Pick<ManageRow, "approval" | "inReport">): boolean => row.approval === "approved" && row.inReport;

/** In the workspace's own totals: everything approved, also what stays out of the public report. */
export const isCounted = (row: Pick<ManageRow, "approval">): boolean => row.approval === "approved";

/** A row as the public report gets it: nothing private left on it. */
export function publicRow(row: ManageRow, original: string | null): ReportRow {
  const { id, channel, relationship, publisher, handle, title, url, evidenceUrl, recordedOn, counts, source, backlink, credit, summary, featured } = row;
  return { id, channel, relationship, publisher, handle, title, url, evidenceUrl, recordedOn, counts, source, backlink, credit, summary, original, featured };
}

/** The public report's rows out of the dashboard's. The one way there, so both show the same numbers. */
export function publicRowsOf(rows: readonly ManageRow[]): ReportRow[] {
  const open = rows.filter(isPublicRow);
  const titles = new Map(open.map((row) => [row.recordId, row.title]));
  return open.map((row) => publicRow(row, row.originalId ? (titles.get(row.originalId) ?? null) : null));
}

/** Why the server did not do something; the dashboard has words for each (lib/i18n/impact-manage.ts). */
export const MANAGE_ERRORS = [
  "not_found",
  "name",
  "prepared_by",
  "period",
  "address",
  "address_taken",
  "cover",
  "publisher",
  "title",
  "url",
  "duplicate",
  "channel",
  "article_repost",
  "has_reposts",
  "original",
  "number",
  "date",
  "evidence",
  "evidence_secret",
  "evidence_same",
  "evidence_missing",
  "too_many",
  "project_full",
  "busy",
  "network_post",
  "short_link",
  "not_article",
  "target",
  "target_same",
  "tracked",
  "in_tables",
  "brief",
  "follow_up",
  "live_url",
  "note",
  "plan",
  "limit",
  "storage",
  "file_type",
  "file_size",
  "generic",
] as const;
export type ManageError = (typeof MANAGE_ERRORS)[number];

export type ManageCard = {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  preparedBy: string;
  coverUrl: string | null;
  topic: string | null;
  isPublic: boolean;
  sample: boolean;
  featured: boolean;
  /** An administrator took it down. */
  removed: boolean;
};

/** A project in the list. The counts are null for projects far down a long list. */
export type ManageListCard = ManageCard & { publications: number | null; waiting: number | null };

export type ManageBrief = { id: string; kind: ImpactBriefKind; title: string; audience: string; targetUrl: string; body: string; sources: string[]; stage: ImpactBriefStage; liveUrl: string | null };

export type ManageCommitment = { channel: ImpactChannel; agreed: number };

/** One project as the dashboard shows it. */
export type ManageProject = ManageCard & {
  reference: string;
  periodStart: string | null;
  periodEnd: string | null;
  results: { visits: number | null; inquiries: number | null; bookings: number | null; note: string | null };
  rows: ManageRow[];
  commitments: ManageCommitment[];
  briefs: ManageBrief[];
  trend: { day: string; views: number }[];
  /** Today (UTC), for the date fields. */
  today: string;
};
