/**
 * RepGet Impact's tables (19 December 2026 ticket, migration 0130;
 * docs/impact.md), re-exported by ./schema at its end. Every table goes
 * through ./table's pgTable, so RLS is on with no policy (server-only
 * access). Every row hangs on a project and every project on a workspace.
 *
 * - impact_projects: one campaign and its report.
 * - impact_publications: what was published about it, with its numbers.
 * - impact_commitments: how many own publications were agreed per channel.
 * - impact_snapshots: one row of totals per project and UTC day.
 * - impact_post_shares: shares of Network posts, counted since this release.
 * - impact_briefs: publisher briefs its owner writes and sends by hand (0133).
 *
 * A number that is not known is NULL ("N/A"), never 0.
 */

import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, jsonb, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

import { organizationId, pk, timestamps } from "./columns";
import { user } from "./auth-tables";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { clubPosts } from "./schema";
import { pgTable } from "./table";

const count = (name: string) => bigint(name, { mode: "number" });

export const impactProjects = pgTable(
  "impact_projects",
  {
    id: pk(),
    organizationId: organizationId(),
    /** Who made it; the project stays the workspace's when the account is gone. */
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** "HORA" */
    name: text("name").notNull(),
    /** "Arta care ne unește" */
    subtitle: text("subtitle"),
    /** "Dumitru Culiuc × Image Studio" */
    preparedBy: text("prepared_by").notNull(),
    /** /impact/<slug> (lib/impact/config.ts SLUG_PATTERN). */
    slug: text("slug").notNull(),
    coverUrl: text("cover_url"),
    /** The Network hashtag it collects, without "#", as its owner wrote it; compared without upper and lower case. */
    networkTopic: text("network_topic"),
    /** What the report covers, as text on it. It does not filter publications. */
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    /** "RGI-HORA-2026": printed on the report, looked up by "Check a report". */
    reportReference: text("report_reference").notNull(),
    /** "private" (default) | "public" */
    visibility: text("visibility").default("private").notNull(),
    /** When it was first made public. */
    publishedAt: timestamp("published_at"),
    /** Made-up numbers to show what a report looks like: labelled on every page, never indexed, never updated by the jobs. */
    isSample: boolean("is_sample").default(false).notNull(),
    /** First in its workspace's portfolio (round 2). */
    featured: boolean("featured").default(false).notNull(),
    /** "Business results" (the design's Delivery & results tab): entered by hand. */
    resultVisits: count("result_visits"),
    resultInquiries: count("result_inquiries"),
    resultBookings: count("result_bookings"),
    /** Dates, sources and how the results were attributed. */
    resultsNote: text("results_note"),
    /** An administrator took the public report down; only an administrator puts it back. */
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    /** When the owner was last emailed about readers' suggestions (0144): at most one email a day. */
    suggestionsMailedAt: timestamp("suggestions_mailed_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("impact_projects_slug_uidx").on(table.slug),
    uniqueIndex("impact_projects_reference_uidx").on(table.reportReference),
    index("impact_projects_org_idx").on(table.organizationId, table.createdAt),
    index("impact_projects_public_idx").on(table.publishedAt).where(sql`${table.visibility} = 'public' and ${table.removedAt} is null`),
    check("impact_projects_visibility_check", sql`${table.visibility} in ('private', 'public')`),
    check("impact_projects_slug_check", sql`${table.slug} ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'`),
    check("impact_projects_text_check", sql`char_length(${table.name}) between 1 and 160 and char_length(${table.preparedBy}) between 1 and 160 and (${table.subtitle} is null or char_length(${table.subtitle}) between 1 and 200)`),
    check("impact_projects_topic_check", sql`${table.networkTopic} is null or (char_length(${table.networkTopic}) between 1 and 30 and ${table.networkTopic} !~ '[#[:space:]]')`),
    check("impact_projects_period_check", sql`${table.periodStart} is null or ${table.periodEnd} is null or ${table.periodEnd} >= ${table.periodStart}`),
    check("impact_projects_results_check", sql`coalesce(${table.resultVisits}, 0) >= 0 and coalesce(${table.resultInquiries}, 0) >= 0 and coalesce(${table.resultBookings}, 0) >= 0`),
  ],
);

/**
 * One publication. For a RepGet Network post (network_post_id) the numbers
 * are read live and stay NULL here; the row only carries what the owner
 * decided about the post: approved or hidden, its relationship, featured.
 * Network posts without a row: the project's own count, other people's wait
 * for the owner (lib/impact/network-posts.ts).
 */
export const impactPublications = pgTable(
  "impact_publications",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => impactProjects.id, { onDelete: "cascade" }),
    /** IMPACT_CHANNELS (lib/impact/config.ts). */
    channel: text("channel").notNull(),
    /** IMPACT_RELATIONSHIPS */
    relationship: text("relationship").default("owned").notNull(),
    /** "Image Studio", "Radio Moldova" */
    publisher: text("publisher").notNull(),
    /** "@imagestudio", or a website's domain. */
    handle: text("handle"),
    title: text("title").notNull(),
    url: text("url"),
    /** The address without what does not matter, so one link is added once (lib/impact/links.ts urlKey). */
    urlKey: text("url_key"),
    /** The post this one reposts. */
    originalId: uuid("original_id").references((): AnyPgColumn => impactPublications.id, { onDelete: "set null" }),
    networkPostId: uuid("network_post_id").references(() => clubPosts.id, { onDelete: "cascade" }),
    /** NULL = not known. An article's views are its page views. */
    views: count("views"),
    likes: count("likes"),
    comments: count("comments"),
    shares: count("shares"),
    saves: count("saves"),
    /** IMPACT_SOURCES: who counted. */
    source: text("source").default("manual").notNull(),
    /** A (redacted) analytics picture; shown to readers only with share_evidence. */
    evidenceUrl: text("evidence_url"),
    shareEvidence: boolean("share_evidence").default(false).notNull(),
    /** The day the numbers are from. */
    recordedOn: date("recorded_on").notNull(),
    /** When YouTube was last asked for the numbers, also when it had none (0133; lib/impact/youtube.ts). */
    checkedAt: timestamp("checked_at"),
    /** When this link, found among no connected account's imported posts, started an import (0135; lib/impact/connected.ts): one import a link, so the monthly allowance is not used up on a post that is never there. Cleared when the link changes. */
    importAskedAt: timestamp("import_asked_at"),
    /** "Include in public report" */
    inPublicReport: boolean("in_public_report").default(false).notNull(),
    /** IMPACT_APPROVALS: somebody else's contribution waits ("pending") until the owner says so. */
    approval: text("approval").default("approved").notNull(),
    featured: boolean("featured").default(false).notNull(),
    /** The article names the author. */
    directCredit: boolean("direct_credit").default(false).notNull(),
    /** The article links to the project (as its owner reports it). */
    backlink: boolean("backlink").default(false).notNull(),
    /** The page the backlink points at, and since when it is tracked. */
    destinationUrl: text("destination_url"),
    trackedOn: date("tracked_on"),
    /** An article's summary and its language ("RO"). */
    summary: text("summary"),
    language: text("language"),
    /** Openings of the article from the dashboard and from the public report (round 2). */
    workspaceClicks: integer("workspace_clicks").default(0).notNull(),
    reportClicks: integer("report_clicks").default(0).notNull(),
    addedBy: text("added_by").references(() => user.id, { onDelete: "set null" }),
    /** A reader suggested it on the public report (0144; lib/impact/suggest.ts): it waits (approval "pending") until the project's people add or dismiss it. */
    suggestedAt: timestamp("suggested_at"),
    /** The address the reader left for a reply, if any. Never shown in the report. */
    suggesterEmail: text("suggester_email"),
    ...timestamps,
  },
  (table) => [
    index("impact_publications_project_idx").on(table.projectId, table.createdAt),
    uniqueIndex("impact_publications_url_uidx").on(table.projectId, table.urlKey).where(sql`${table.urlKey} is not null`),
    uniqueIndex("impact_publications_network_post_uidx").on(table.projectId, table.networkPostId).where(sql`${table.networkPostId} is not null`),
    index("impact_publications_post_idx").on(table.networkPostId).where(sql`${table.networkPostId} is not null`),
    index("impact_publications_youtube_idx").on(table.checkedAt).where(sql`${table.channel} = 'youtube' and ${table.url} is not null`),
    index("impact_publications_original_idx").on(table.originalId).where(sql`${table.originalId} is not null`),
    index("impact_publications_suggested_idx").on(table.projectId, table.suggestedAt).where(sql`${table.suggestedAt} is not null and ${table.approval} = 'pending'`),
    check(
      "impact_publications_channel_check",
      sql`${table.channel} in ('instagram', 'youtube', 'facebook', 'tiktok', 'network', 'linkedin', 'pinterest', 'x', 'threads', 'reddit', 'quora', 'bluesky', 'google_business', 'article', 'other')`,
    ),
    check("impact_publications_relationship_check", sql`${table.relationship} in ('owned', 'mention', 'repost', 'contributor', 'placement', 'unclassified')`),
    check("impact_publications_source_check", sql`${table.source} in ('automatic', 'manual', 'youtube', 'connected')`),
    check("impact_publications_approval_check", sql`${table.approval} in ('pending', 'approved', 'hidden')`),
    check("impact_publications_article_check", sql`not (${table.channel} = 'article' and ${table.relationship} = 'repost')`),
    check("impact_publications_original_check", sql`${table.originalId} is null or (${table.relationship} = 'repost' and ${table.originalId} <> ${table.id})`),
    check("impact_publications_network_check", sql`${table.networkPostId} is null or ${table.channel} = 'network'`),
    check("impact_publications_backlink_check", sql`not ${table.backlink} or ${table.channel} = 'article'`),
    check(
      "impact_publications_counts_check",
      sql`coalesce(${table.views}, 0) >= 0 and coalesce(${table.likes}, 0) >= 0 and coalesce(${table.comments}, 0) >= 0 and coalesce(${table.shares}, 0) >= 0 and coalesce(${table.saves}, 0) >= 0`,
    ),
    check("impact_publications_evidence_check", sql`not ${table.shareEvidence} or ${table.evidenceUrl} is not null`),
  ],
);

/** "Agreed work": how many own publications were promised on a channel. */
export const impactCommitments = pgTable(
  "impact_commitments",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => impactProjects.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    agreed: integer("agreed").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("impact_commitments_project_channel_uidx").on(table.projectId, table.channel),
    check(
      "impact_commitments_channel_check",
      sql`${table.channel} in ('instagram', 'youtube', 'facebook', 'tiktok', 'network', 'linkedin', 'pinterest', 'x', 'threads', 'reddit', 'quora', 'bluesky', 'google_business', 'article', 'other')`,
    ),
    check("impact_commitments_agreed_check", sql`${table.agreed} between 1 and 9999`),
  ],
);

/** The public report's totals at the end of a UTC day: "Social views over time" (lib/impact/snapshots.ts). Social posts only; articles are a count. */
export const impactSnapshots = pgTable(
  "impact_snapshots",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => impactProjects.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: count("views"),
    likes: count("likes"),
    comments: count("comments"),
    /** Shares on originals; a repost's own shares are never added. */
    shares: count("shares"),
    saves: count("saves"),
    posts: integer("posts").default(0).notNull(),
    articles: integer("articles").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("impact_snapshots_project_day_uidx").on(table.projectId, table.day)],
);

/**
 * A Network post shared from its Share menu or with "Copy link": once per
 * person, post and UTC day. `person` is a keyed hash made anew for every post
 * and day (lib/impact/shares.ts), so it names nobody and cannot be followed
 * from one post or day to the next.
 */
export const impactPostShares = pgTable(
  "impact_post_shares",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    person: text("person").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("impact_post_shares_once_uidx").on(table.postId, table.day, table.person)],
);

/** A publisher brief (the design's Backlinks tab): a story idea with its sources. Written here, sent by its owner; nothing is checked. */
export const impactBriefs = pgTable(
  "impact_briefs",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => impactProjects.id, { onDelete: "cascade" }),
    /** IMPACT_BRIEF_KINDS: a new story, an agreed placement, or a missing link in an article that exists. */
    kind: text("kind").default("pitch").notNull(),
    title: text("title").notNull(),
    /** "Relevant publisher topics" */
    audience: text("audience").notNull(),
    targetUrl: text("target_url").notNull(),
    body: text("body").notNull(),
    /** Ids of the project's articles it names. One that was removed since is skipped. */
    sources: jsonb("sources").$type<string[]>().default([]).notNull(),
    /** "draft" | "ready" | "recorded" (its owner says it is online). */
    stage: text("stage").default("draft").notNull(),
    liveUrl: text("live_url"),
    ...timestamps,
  },
  (table) => [
    index("impact_briefs_project_idx").on(table.projectId, table.createdAt),
    check("impact_briefs_kind_check", sql`${table.kind} in ('pitch', 'placement', 'follow_up')`),
    check("impact_briefs_stage_check", sql`${table.stage} in ('draft', 'ready', 'recorded')`),
    check("impact_briefs_live_check", sql`${table.stage} <> 'recorded' or ${table.liveUrl} is not null`),
  ],
);
