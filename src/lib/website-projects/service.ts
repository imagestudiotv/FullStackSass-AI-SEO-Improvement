import "server-only";

import { and, asc, desc, eq, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin/audit";
import { walletOf } from "@/lib/credits/spend";
import { quoteRevisionOf } from "@/lib/credits/quote-topup-shared";
import { db } from "@/lib/db";
import { member, organization, user } from "@/lib/db/auth-tables";
import { addonPurchases, websiteProjectFiles, websiteProjectMessages, websiteProjects } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { WEBSITE_PROJECT_WORKSPACE_COPY, type WorkspaceErrorKey } from "@/lib/i18n/website-project-workspace";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import type { Locale } from "@/lib/i18n/config";

import { tellClient, type ClientEvent } from "./emails";
import { deleteProjectFiles, projectFilePath, projectStorageAvailable, signedProjectUpload, storedProjectFileSize } from "./files";
import { emailWebsiteProjectToAdmins } from "./notify";
import { cleanProjectUrl, isWebsiteProjectKind, MAX_OPEN_QUOTE_REQUESTS, MAX_WEBSITE_PROJECT_CREDITS, type WebsiteProjectKind, type WebsiteProjectStatus } from "./shared";
import {
  checkProjectFile,
  defaultSiteType,
  FILE_RETENTION_MONTHS,
  FINAL_STAGE,
  isImageType,
  isSiteTypeFor,
  isStage,
  MAX_MESSAGE_LENGTH,
  MAX_TITLE_LENGTH,
  PAID_STAGE,
  projectFileHref,
  projectReference,
  PROPOSAL_STAGE,
  STAGE_NAMES_EN,
  TEMPLATE_PATTERN,
  trackOf,
  type AdminProjectDetail,
  type MessageAuthor,
  type MessageKind,
  type ProjectDetail,
  type ProjectFileView,
  type ProjectMessageView,
  type ProjectSummary,
  type SiteType,
} from "./workspace-shared";

/**
 * The website project workspace's rules, in one place (workspace-shared.ts
 * says what a project is). The "use server" files - workspace-actions.ts for
 * the customer, admin.ts for the team - check who is asking and call these.
 *
 * WHO SEES WHAT. A customer acts as their workspace (organizationId from
 * requireOrg, never from the browser): every read and write names it, so
 * another workspace's project simply does not exist for them, and they never
 * see an internal note or file. The team (requireAdmin) sees every project.
 *
 * EVERY CHANGE IS CONDITIONAL ON THE STATE IT EXPECTS (as admin.ts always
 * was): a quote can be replaced only while unpaid, the payment holds the
 * row while it charges, and the database refuses a stage past the proposal
 * before payment and "launched" without the handover (migration checks).
 *
 * EMAILS AND NOTICES AFTER COMMIT, and never able to undo what was saved.
 */

export type ClientActor = { side: "client"; organizationId: string; userId: string; locale: Locale };
export type TeamActor = { side: "team"; userId: string; email: string; name: string | null };

export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; error: string; code: WorkspaceErrorKey | "stale" | "invalid" | "tooManyOpen" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOSED: WebsiteProjectStatus[] = ["fulfilled", "declined"];
const UNPAID: WebsiteProjectStatus[] = ["quote_requested", "quoted"];

function refuse(actor: ClientActor | TeamActor | null, code: WorkspaceErrorKey): { ok: false; error: string; code: WorkspaceErrorKey } {
  const locale = actor?.side === "client" ? actor.locale : "en";
  return { ok: false, error: WEBSITE_PROJECT_WORKSPACE_COPY[locale].errors[code], code };
}

/** For the team only: plain English, as the admin screens are. */
function teamError(error: string, code: "stale" | "invalid" = "invalid"): { ok: false; error: string; code: "stale" | "invalid" } {
  return { ok: false, error, code };
}

const STALE = "This project has changed. Reload the page.";

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\r\n/g, "\n").trim();
  if (!trimmed) return null;
  return trimmed.length > max ? null : trimmed;
}

/** The team's name as the customer sees it on a message: the project lead when there is one. */
function teamVoice(assignee: string | null, locale: Locale = "en"): string {
  return assignee?.trim() || WEBSITE_PROJECT_WORKSPACE_COPY[locale].teamName;
}

/* ============================================================ creating */

export type StartProjectInput = {
  kind: WebsiteProjectKind;
  /** One per form opened: a double click or a retry makes one project. */
  requestKey: string;
  name: string;
  /** What the project is about (workspace-shared.ts CREATION_TYPES / IMPROVEMENT_FOCUS). */
  siteType?: string | null;
  /** The concept template the customer looked at (stream G2's fixed templates). */
  conceptTemplate?: string | null;
  brief: string;
  /** The desired domain, or the existing website. */
  domain?: string | null;
  requirements?: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone?: string | null;
};

/**
 * Opens a project for the customer's workspace: costs nothing, reserves
 * nothing. The team is told by email and by the inbox's count.
 */
export async function startProject(actor: ClientActor, input: StartProjectInput): Promise<Outcome<{ id: string; created: boolean }>> {
  if (!isWebsiteProjectKind(input.kind) || !UUID.test(input.requestKey ?? "")) return refuse(actor, "notFound");
  const name = text(input.name, 120);
  if (!name) return refuse(actor, "nameMissing");
  const brief = text(input.brief, 4000);
  if (!brief || brief.length < 20) return refuse(actor, "briefShort");
  if (input.siteType && !isSiteTypeFor(input.kind, input.siteType)) return refuse(actor, "siteType");
  const siteType: SiteType = input.siteType && isSiteTypeFor(input.kind, input.siteType) ? input.siteType : defaultSiteType(input.kind);
  const template = input.conceptTemplate ? input.conceptTemplate.trim().toLowerCase() : null;
  if (template && !TEMPLATE_PATTERN.test(template)) return refuse(actor, "template");
  let domain: string | null = null;
  let existingUrl: string | null = null;
  if (input.domain?.trim()) {
    const url = cleanProjectUrl(input.domain);
    if (!url) return refuse(actor, "domain");
    domain = new URL(url).hostname.replace(/^www\./, "");
    if (input.kind !== "new") existingUrl = url;
  }
  const contactEmail = text(input.contactEmail, 254)?.toLowerCase() ?? null;
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return refuse(actor, "contactEmail");
  const contactName = text(input.contactName, 120) ?? name;
  const requirements = text(input.requirements, 4000);
  const contactPhone = text(input.contactPhone, 40);

  const outcome = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`website-projects:${actor.organizationId}`}))`);
    const [already] = await tx
      .select({ id: websiteProjects.id })
      .from(websiteProjects)
      .where(and(eq(websiteProjects.organizationId, actor.organizationId), eq(websiteProjects.requestKey, input.requestKey)))
      .limit(1);
    if (already) return { id: already.id, created: false };

    const [waiting] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(websiteProjects)
      .where(and(eq(websiteProjects.organizationId, actor.organizationId), eq(websiteProjects.status, "quote_requested")));
    if (Number(waiting?.count ?? 0) >= MAX_OPEN_QUOTE_REQUESTS) return null;

    const now = new Date();
    const [project] = await tx
      .insert(websiteProjects)
      .values({
        organizationId: actor.organizationId,
        userId: actor.userId,
        kind: input.kind,
        requestKey: input.requestKey,
        name,
        siteType,
        conceptTemplate: template,
        domain,
        existingUrl,
        brief,
        requirements,
        contactName,
        contactEmail,
        contactPhone,
        lastMessageAt: now,
        lastClientMessageAt: now,
        clientReadAt: now,
      })
      .returning({ id: websiteProjects.id });
    // The brief opens the conversation, as the customer's first message.
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: actor.organizationId,
      author: "client",
      userId: actor.userId,
      kind: "text",
      body: brief,
      createdAt: now,
    });
    if (template) {
      await tx.insert(websiteProjectMessages).values({
        projectId: project.id,
        organizationId: actor.organizationId,
        author: "system",
        kind: "concept",
        title: template,
        createdAt: new Date(now.getTime() + 1),
      });
    }
    return { id: project.id, created: true };
  });
  if (!outcome) return { ok: false, error: WEBSITE_PROJECT_COPY[actor.locale].tooManyOpen, code: "tooManyOpen" };

  if (outcome.created) {
    await emailWebsiteProjectToAdmins({ organizationId: actor.organizationId, kindLabel: KIND_NAMES_EN[input.kind], stage: "requested", projectName: name, projectId: outcome.id, excerpt: brief });
  }
  return { ok: true, ...outcome };
}

export const KIND_NAMES_EN: Record<WebsiteProjectKind, string> = {
  new: "New website",
  redesign: "Website redesign",
  improvements: "Website improvements",
};

/* ============================================================== reading */

const projectColumns = {
  id: websiteProjects.id,
  organizationId: websiteProjects.organizationId,
  userId: websiteProjects.userId,
  kind: websiteProjects.kind,
  status: websiteProjects.status,
  name: websiteProjects.name,
  siteType: websiteProjects.siteType,
  conceptTemplate: websiteProjects.conceptTemplate,
  domain: websiteProjects.domain,
  stage: websiteProjects.stage,
  assignee: websiteProjects.assignee,
  creditCost: websiteProjects.creditCost,
  createdAt: websiteProjects.createdAt,
  lastMessageAt: websiteProjects.lastMessageAt,
  brief: websiteProjects.brief,
  requirements: websiteProjects.requirements,
  existingUrl: websiteProjects.existingUrl,
  finalUrl: websiteProjects.finalUrl,
  contactName: websiteProjects.contactName,
  contactEmail: websiteProjects.contactEmail,
  scope: websiteProjects.scope,
  quoteTitle: websiteProjects.quoteTitle,
  quotedAt: websiteProjects.quotedAt,
  creditsPaid: websiteProjects.creditsPaid,
  paidAt: websiteProjects.paidAt,
  fulfilledAt: websiteProjects.fulfilledAt,
  declinedAt: websiteProjects.declinedAt,
  declineReason: websiteProjects.declineReason,
  teamReadAt: websiteProjects.teamReadAt,
  clientReadAt: websiteProjects.clientReadAt,
};

type ProjectRow = {
  id: string;
  organizationId: string;
  kind: string;
  status: string;
  name: string | null;
  siteType: string | null;
  conceptTemplate: string | null;
  domain: string | null;
  stage: number;
  assignee: string | null;
  creditCost: number | null;
  createdAt: Date;
  lastMessageAt: Date;
};

/**
 * Unread for one side: for the team, the customer's messages (and approval
 * answers) since the team last opened it; for the customer, what the team
 * showed them since they last opened it. Internal notes are never unread for
 * the customer.
 */
function unreadSql(side: "client" | "team"): SQL<number> {
  if (side === "team") {
    return sql<number>`(
      select count(*)::int from ${websiteProjectMessages} m
      where m.project_id = ${websiteProjects.id}
        and ((m.author = 'client' and m.created_at > coalesce(${websiteProjects.teamReadAt}, '-infinity'::timestamp))
          or (m.kind = 'approval' and m.responded_at > coalesce(${websiteProjects.teamReadAt}, '-infinity'::timestamp)))
    )`;
  }
  return sql<number>`(
    select count(*)::int from ${websiteProjectMessages} m
    where m.project_id = ${websiteProjects.id} and m.author <> 'client' and not m.internal
      and m.created_at > coalesce(${websiteProjects.clientReadAt}, '-infinity'::timestamp)
  )`;
}

function summaryOf(row: ProjectRow & { unread: number }, fallbackName: string): ProjectSummary {
  const kind: WebsiteProjectKind = isWebsiteProjectKind(row.kind) ? row.kind : "new";
  return {
    id: row.id,
    reference: projectReference(row.id),
    kind,
    track: trackOf(kind),
    name: row.name?.trim() || fallbackName,
    siteType: isSiteTypeFor(kind, row.siteType) ? row.siteType : null,
    conceptTemplate: row.conceptTemplate,
    domain: row.domain,
    stage: isStage(row.stage) ? row.stage : 0,
    status: row.status as WebsiteProjectStatus,
    assignee: row.assignee,
    creditCost: row.creditCost,
    createdAt: row.createdAt,
    lastMessageAt: row.lastMessageAt,
    unread: Number(row.unread ?? 0),
  };
}

/** The customer's projects, newest activity first. */
export async function listClientProjects(organizationId: string): Promise<ProjectSummary[]> {
  const rows = await db
    .select({ ...projectColumns, orgName: organization.name, unread: unreadSql("client") })
    .from(websiteProjects)
    .innerJoin(organization, eq(organization.id, websiteProjects.organizationId))
    .where(eq(websiteProjects.organizationId, organizationId))
    .orderBy(desc(websiteProjects.lastMessageAt))
    .limit(100);
  return rows.map((row) => summaryOf(row, row.orgName));
}

export type InboxFilter = "all" | "new" | "active";
export type InboxProject = ProjectSummary & { organizationName: string; contactEmail: string };

/**
 * The team's inbox: every workspace's projects, newest activity first. "New" is
 * a request nobody has quoted yet (the first stage); "In progress" the stages
 * in between (the mockups' filters). Search reads the name, the domain, the
 * reference, the workspace and the contact address.
 */
export async function listInbox(options: { query?: string; filter?: InboxFilter; kind?: "creation" | "improvements" | null } = {}): Promise<{
  projects: InboxProject[];
  newCount: number;
  unreadCount: number;
}> {
  const conditions: SQL[] = [];
  if (options.filter === "new") conditions.push(eq(websiteProjects.stage, 0), ne(websiteProjects.status, "declined"));
  if (options.filter === "active") conditions.push(sql`${websiteProjects.stage} between 1 and 4`, ne(websiteProjects.status, "declined"));
  if (options.kind === "improvements") conditions.push(eq(websiteProjects.kind, "improvements"));
  if (options.kind === "creation") conditions.push(ne(websiteProjects.kind, "improvements"));
  const query = options.query?.trim().slice(0, 100);
  if (query) {
    const like = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const reference = query.replace(/^wp-?/i, "").toLowerCase();
    conditions.push(
      or(
        ilike(websiteProjects.name, like),
        ilike(websiteProjects.domain, like),
        ilike(websiteProjects.contactEmail, like),
        ilike(websiteProjects.contactName, like),
        ilike(organization.name, like),
        /^[0-9a-f]{2,32}$/.test(reference) ? sql`replace(${websiteProjects.id}::text, '-', '') like ${`${reference}%`}` : sql`false`,
      )!,
    );
  }
  const [rows, [counts]] = await Promise.all([
    db
      .select({ ...projectColumns, orgName: organization.name, unread: unreadSql("team") })
      .from(websiteProjects)
      .innerJoin(organization, eq(organization.id, websiteProjects.organizationId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(websiteProjects.lastMessageAt))
      .limit(300),
    db
      .select({
        newCount: sql<number>`count(*) filter (where ${websiteProjects.stage} = 0 and ${websiteProjects.status} <> 'declined')::int`,
        unreadCount: sql<number>`count(*) filter (where ${websiteProjects.lastClientMessageAt} > coalesce(${websiteProjects.teamReadAt}, '-infinity'::timestamp))::int`,
      })
      .from(websiteProjects)
      .where(options.kind === "improvements" ? eq(websiteProjects.kind, "improvements") : options.kind === "creation" ? ne(websiteProjects.kind, "improvements") : undefined),
  ]);
  return {
    projects: rows.map((row) => ({ ...summaryOf(row, row.orgName), organizationName: row.orgName, contactEmail: row.contactEmail })),
    newCount: Number(counts?.newCount ?? 0),
    unreadCount: Number(counts?.unreadCount ?? 0),
  };
}

function fileView(file: typeof websiteProjectFiles.$inferSelect): ProjectFileView {
  const live = file.status === "ready";
  return {
    id: file.id,
    name: file.fileName,
    contentType: file.contentType,
    size: file.sizeBytes,
    internal: file.internal,
    author: file.author as MessageAuthor,
    createdAt: file.createdAt,
    href: live ? projectFileHref(file.id) : null,
    previewHref: live && isImageType(file.contentType) ? projectFileHref(file.id, { inline: true }) : null,
  };
}

async function detailOf(
  where: SQL,
  side: "client" | "team",
): Promise<(ProjectDetail & { organizationId: string; organizationName: string; accountEmail: string | null }) | null> {
  const [row] = await db
    .select({ ...projectColumns, orgName: organization.name, accountEmail: user.email, unread: unreadSql(side) })
    .from(websiteProjects)
    .innerJoin(organization, eq(organization.id, websiteProjects.organizationId))
    .leftJoin(user, eq(user.id, websiteProjects.userId))
    .where(where)
    .limit(1);
  if (!row) return null;

  const visible = side === "team" ? undefined : eq(websiteProjectMessages.internal, false);
  const [messages, files] = await Promise.all([
    db
      .select({ message: websiteProjectMessages, file: websiteProjectFiles })
      .from(websiteProjectMessages)
      .leftJoin(websiteProjectFiles, eq(websiteProjectFiles.id, websiteProjectMessages.fileId))
      .where(and(eq(websiteProjectMessages.projectId, row.id), visible))
      .orderBy(asc(websiteProjectMessages.createdAt), asc(websiteProjectMessages.id))
      .limit(2000),
    db
      .select()
      .from(websiteProjectFiles)
      .where(
        and(
          eq(websiteProjectFiles.projectId, row.id),
          ne(websiteProjectFiles.status, "pending"),
          side === "team" ? undefined : eq(websiteProjectFiles.internal, false),
        ),
      )
      .orderBy(desc(websiteProjectFiles.createdAt)),
  ]);

  const summary = summaryOf(row, row.orgName);
  const clientName = summary.name;
  return {
    ...summary,
    brief: row.brief,
    requirements: row.requirements,
    existingUrl: row.existingUrl,
    finalUrl: row.finalUrl,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    scope: row.scope,
    quoteTitle: row.quoteTitle,
    quoteRevision: row.status === "quoted" ? quoteRevisionOf(row.quotedAt) : null,
    creditsPaid: row.creditsPaid,
    paidAt: row.paidAt,
    completedAt: row.fulfilledAt,
    declineReason: row.declineReason,
    organizationId: row.organizationId,
    organizationName: row.orgName,
    accountEmail: row.accountEmail ?? null,
    files: files.map(fileView),
    messages: messages.map(({ message, file }): ProjectMessageView => ({
      id: message.id,
      author: message.author as MessageAuthor,
      authorName: message.author === "client" ? clientName : message.authorName?.trim() || WEBSITE_PROJECT_WORKSPACE_COPY.en.teamName,
      kind: message.kind as MessageKind,
      body: message.body,
      internal: message.internal,
      title: message.title,
      details: message.details,
      credits: message.credits,
      stage: message.stage,
      status: message.status,
      response: message.response,
      respondedAt: message.respondedAt,
      file: file && file.status !== "pending" ? fileView(file) : null,
      createdAt: message.createdAt,
    })),
  };
}

/** One project as its customer sees it: no internal notes or files. Null when it is not this workspace's. */
export async function getClientProject(organizationId: string, projectId: string): Promise<ProjectDetail | null> {
  if (!UUID.test(projectId)) return null;
  const detail = await detailOf(and(eq(websiteProjects.id, projectId), eq(websiteProjects.organizationId, organizationId))!, "client");
  if (!detail) return null;
  // Who the workspace is and its account address are the team's to see, not part of the customer's view.
  const rest: ProjectDetail & Partial<Pick<AdminProjectDetail, "organizationId" | "organizationName" | "accountEmail">> = { ...detail };
  delete rest.organizationId;
  delete rest.organizationName;
  delete rest.accountEmail;
  return rest;
}

/** One project for the team, with everything in it and what the workspace can spend. */
export async function getAdminProject(projectId: string): Promise<AdminProjectDetail | null> {
  if (!UUID.test(projectId)) return null;
  const detail = await detailOf(eq(websiteProjects.id, projectId), "team");
  if (!detail) return null;
  const wallet = await walletOf(db, detail.organizationId);
  return { ...detail, availableCredits: wallet.available };
}

/* ============================================================ messages */

type Located = { id: string; organizationId: string; status: string; kind: string; stage: number; assignee: string | null; name: string | null };

async function locate(executor: Executor, actor: ClientActor | TeamActor, projectId: string, lock = false): Promise<Located | null> {
  if (!UUID.test(projectId)) return null;
  const query = executor
    .select({
      id: websiteProjects.id,
      organizationId: websiteProjects.organizationId,
      status: websiteProjects.status,
      kind: websiteProjects.kind,
      stage: websiteProjects.stage,
      assignee: websiteProjects.assignee,
      name: websiteProjects.name,
    })
    .from(websiteProjects)
    .where(
      actor.side === "client"
        ? and(eq(websiteProjects.id, projectId), eq(websiteProjects.organizationId, actor.organizationId))
        : eq(websiteProjects.id, projectId),
    )
    .limit(1);
  const [row] = lock ? await query.for("update") : await query;
  return row ?? null;
}

/** Moves the project's activity markers after something was added to its conversation. */
async function touch(executor: Executor, projectId: string, author: MessageAuthor, internal: boolean, at: Date) {
  await executor
    .update(websiteProjects)
    .set({
      lastMessageAt: at,
      ...(author === "client" ? { lastClientMessageAt: at, clientReadAt: at } : {}),
      ...(author !== "client" && !internal ? { lastTeamMessageAt: at } : {}),
      // Whoever writes has read what came before.
      ...(author === "team" ? { teamReadAt: at } : {}),
      updatedAt: at,
    })
    .where(eq(websiteProjects.id, projectId));
}

/**
 * Posts a message. The customer's go to the team (email to the administrators,
 * the inbox's count); the team's to the customer (email and notice) unless it
 * is an internal note, which the customer never sees.
 */
export async function postMessage(actor: ClientActor | TeamActor, projectId: string, input: { body: string; internal?: boolean }): Promise<Outcome<{ id: string }>> {
  const internal = actor.side === "team" && Boolean(input.internal);
  if (typeof input.body !== "string" || !input.body.trim()) return refuse(actor, "empty");
  const body = text(input.body, MAX_MESSAGE_LENGTH);
  if (!body) return refuse(actor, "tooLong");

  const result = await db.transaction(async (tx) => {
    const project = await locate(tx, actor, projectId);
    if (!project) return null;
    const now = new Date();
    const [message] = await tx
      .insert(websiteProjectMessages)
      .values({
        projectId: project.id,
        organizationId: project.organizationId,
        author: actor.side,
        userId: actor.userId,
        authorName: actor.side === "team" ? (internal ? actor.name || actor.email : teamVoice(project.assignee)) : null,
        kind: "text",
        body,
        internal,
        createdAt: now,
      })
      .returning({ id: websiteProjectMessages.id });
    await touch(tx, project.id, actor.side, internal, now);
    return { id: message.id, project };
  });
  if (!result) return refuse(actor, "notFound");

  if (actor.side === "client") {
    await emailWebsiteProjectToAdmins({
      organizationId: result.project.organizationId,
      kindLabel: KIND_NAMES_EN[isWebsiteProjectKind(result.project.kind) ? result.project.kind : "new"],
      stage: "message",
      projectName: result.project.name ?? undefined,
      projectId: result.project.id,
      excerpt: body,
    });
  } else if (!internal) {
    await tellClient({ projectId: result.project.id, key: "message", excerpt: body, vars: { team: teamVoice(result.project.assignee) } });
  }
  return { ok: true, id: result.id };
}

/** Marks the conversation read for one side (the customer, or the team as a whole). */
export async function markRead(actor: ClientActor | TeamActor, projectId: string): Promise<Outcome> {
  const project = await locate(db, actor, projectId);
  if (!project) return refuse(actor, "notFound");
  await db
    .update(websiteProjects)
    .set(actor.side === "client" ? { clientReadAt: new Date() } : { teamReadAt: new Date() })
    .where(eq(websiteProjects.id, project.id));
  return { ok: true };
}

/* =============================================================== files */

/**
 * Step 1 of sharing a file: checks it, records it as pending and returns the
 * address the browser sends it to. Nothing is shown until step 2.
 */
export async function prepareUpload(
  actor: ClientActor | TeamActor,
  projectId: string,
  file: { name: string; type: string; size: number; internal?: boolean },
): Promise<Outcome<{ fileId: string; uploadUrl: string; contentType: string }>> {
  const checked = checkProjectFile(file);
  if (!checked.ok) return refuse(actor, checked.reason === "type" ? "fileType" : checked.reason === "size" ? "fileSize" : "fileName");
  if (!projectStorageAvailable()) return refuse(actor, "storage");
  const project = await locate(db, actor, projectId);
  if (!project) return refuse(actor, "notFound");

  const internal = actor.side === "team" && Boolean(file.internal);
  const fileId = crypto.randomUUID();
  const path = projectFilePath(project.organizationId, project.id, fileId, checked.extension);
  await db.insert(websiteProjectFiles).values({
    id: fileId,
    projectId: project.id,
    organizationId: project.organizationId,
    userId: actor.userId,
    author: actor.side,
    internal,
    storagePath: path,
    fileName: file.name.trim(),
    contentType: checked.contentType,
    sizeBytes: file.size,
    status: "pending",
  });
  try {
    return { ok: true, fileId, uploadUrl: await signedProjectUpload(path), contentType: checked.contentType };
  } catch (error) {
    console.error("[website-projects] upload address failed", error);
    return refuse(actor, "storage");
  }
}

/**
 * Step 2: the file arrived. Checks its size in storage (the browser's word is
 * not taken for it), marks it ready and posts it in the conversation, with
 * an optional line of text.
 */
export async function finishUpload(actor: ClientActor | TeamActor, fileId: string, options: { body?: string | null; quiet?: boolean } = {}): Promise<Outcome<{ messageId: string }>> {
  if (!UUID.test(fileId)) return refuse(actor, "notFound");
  const [file] = await db
    .select()
    .from(websiteProjectFiles)
    .where(
      and(
        eq(websiteProjectFiles.id, fileId),
        eq(websiteProjectFiles.status, "pending"),
        actor.side === "client" ? eq(websiteProjectFiles.organizationId, actor.organizationId) : undefined,
        eq(websiteProjectFiles.userId, actor.userId),
      ),
    )
    .limit(1);
  if (!file) return refuse(actor, "notFound");
  const size = await storedProjectFileSize(file.storagePath).catch(() => null);
  if (size === null) return refuse(actor, "uploadMissing");
  if (size > 10 * 1024 * 1024 || size <= 0) {
    await deleteProjectFiles([file.storagePath]);
    await db.delete(websiteProjectFiles).where(eq(websiteProjectFiles.id, file.id));
    return refuse(actor, "fileSize");
  }
  const body = options.body ? text(options.body, MAX_MESSAGE_LENGTH) : null;

  const result = await db.transaction(async (tx) => {
    const [ready] = await tx
      .update(websiteProjectFiles)
      .set({ status: "ready", sizeBytes: size, updatedAt: new Date() })
      .where(and(eq(websiteProjectFiles.id, file.id), eq(websiteProjectFiles.status, "pending")))
      .returning({ id: websiteProjectFiles.id });
    if (!ready) return null;
    const project = await locate(tx, actor, file.projectId);
    if (!project) return null;
    const now = new Date();
    const [message] = await tx
      .insert(websiteProjectMessages)
      .values({
        projectId: file.projectId,
        organizationId: file.organizationId,
        author: actor.side,
        userId: actor.userId,
        authorName: actor.side === "team" ? (file.internal ? actor.name || actor.email : teamVoice(project.assignee)) : null,
        kind: "file",
        fileId: file.id,
        body,
        internal: file.internal,
        createdAt: now,
      })
      .returning({ id: websiteProjectMessages.id });
    await touch(tx, file.projectId, actor.side, file.internal, now);
    return { messageId: message.id, project };
  });
  if (!result) return refuse(actor, "notFound");

  if (actor.side === "client") {
    // Quiet: RepGet added the file itself (an improvement's picture); the request's own email already told the team.
    if (options.quiet) return { ok: true, messageId: result.messageId };
    await emailWebsiteProjectToAdmins({
      organizationId: file.organizationId,
      kindLabel: KIND_NAMES_EN[isWebsiteProjectKind(result.project.kind) ? result.project.kind : "new"],
      stage: "message",
      projectName: result.project.name ?? undefined,
      projectId: file.projectId,
      fileName: file.fileName,
      excerpt: body,
    });
  } else if (!file.internal) {
    await tellClient({ projectId: file.projectId, key: "file", excerpt: body, vars: { file: file.fileName, team: teamVoice(result.project.assignee) } });
  }
  return { ok: true, messageId: result.messageId };
}

/**
 * A file for download, if this reader may have it: the customer only their
 * own workspace's, never an internal one; the team any. Ready files only.
 */
export async function fileForReader(
  reader: { side: "client"; organizationId: string } | { side: "team" },
  fileId: string,
): Promise<{ path: string; fileName: string; contentType: string } | null> {
  if (!UUID.test(fileId)) return null;
  const [file] = await db
    .select({ path: websiteProjectFiles.storagePath, fileName: websiteProjectFiles.fileName, contentType: websiteProjectFiles.contentType })
    .from(websiteProjectFiles)
    .where(
      and(
        eq(websiteProjectFiles.id, fileId),
        eq(websiteProjectFiles.status, "ready"),
        reader.side === "client" ? and(eq(websiteProjectFiles.organizationId, reader.organizationId), eq(websiteProjectFiles.internal, false)) : undefined,
      ),
    )
    .limit(1);
  return file ?? null;
}

/**
 * A file for a signed-in user: an administrator may have any file; anyone else
 * only a non-internal file of a workspace they are a member of (the membership
 * row decides, as in requireOrg - never the session's active workspace).
 */
export async function fileForUser(
  who: { userId: string; isAdmin: boolean },
  fileId: string,
): Promise<{ path: string; fileName: string; contentType: string } | null> {
  if (who.isAdmin) return fileForReader({ side: "team" }, fileId);
  if (!UUID.test(fileId)) return null;
  const [owner] = await db
    .select({ organizationId: websiteProjectFiles.organizationId })
    .from(websiteProjectFiles)
    .innerJoin(member, and(eq(member.organizationId, websiteProjectFiles.organizationId), eq(member.userId, who.userId)))
    .where(eq(websiteProjectFiles.id, fileId))
    .limit(1);
  if (!owner) return null;
  return fileForReader({ side: "client", organizationId: owner.organizationId }, fileId);
}

/* ============================================================= the quote */

/**
 * Creates the project's quote, or replaces it while it is unpaid (client,
 * 2026-12-08: one quote per project; extra work after payment is a new
 * request). The price is on the project row, so paying and buying the
 * shortfall read it as before; the conversation gets the new version and the
 * older ones are marked replaced. The first quote moves the project to the
 * proposal stage.
 */
export async function setQuote(actor: TeamActor, projectId: string, input: { title: string; scope: string; credits: number }): Promise<Outcome> {
  const title = text(input.title, MAX_TITLE_LENGTH);
  if (!title) return teamError("Give the proposal a title.");
  const scope = text(input.scope, 4000);
  if (!scope || scope.length < 10) return teamError("Describe the scope and deliverables - the customer sees them with the price.");
  if (!Number.isInteger(input.credits) || input.credits <= 0 || input.credits > MAX_WEBSITE_PROJECT_CREDITS) {
    return teamError(`The price is a whole number of credits, from 1 to ${MAX_WEBSITE_PROJECT_CREDITS.toLocaleString("en")}.`);
  }

  const done = await db.transaction(async (tx) => {
    const now = new Date();
    const [project] = await tx
      .update(websiteProjects)
      .set({
        status: "quoted",
        quoteTitle: title,
        scope,
        creditCost: input.credits,
        quotedAt: now,
        quotedBy: actor.email,
        stage: sql`greatest(${websiteProjects.stage}, ${PROPOSAL_STAGE})`,
        updatedAt: now,
      })
      .where(and(eq(websiteProjects.id, projectId), inArray(websiteProjects.status, UNPAID)))
      .returning({ id: websiteProjects.id, organizationId: websiteProjects.organizationId, kind: websiteProjects.kind, assignee: websiteProjects.assignee });
    if (!project) return null;
    const replaced = await tx
      .update(websiteProjectMessages)
      .set({ status: "replaced" })
      .where(and(eq(websiteProjectMessages.projectId, project.id), eq(websiteProjectMessages.kind, "quote"), eq(websiteProjectMessages.status, "open")))
      .returning({ id: websiteProjectMessages.id });
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: "team",
      userId: actor.userId,
      authorName: teamVoice(project.assignee),
      kind: "quote",
      title,
      details: scope,
      credits: input.credits,
      status: "open",
      createdAt: now,
    });
    await touch(tx, project.id, "team", false, now);
    await recordAdminAction(
      {
        actorEmail: actor.email,
        action: "website_project.quoted",
        targetType: "website_project",
        targetId: project.id,
        organizationId: project.organizationId,
        summary: `${replaced.length ? "Replaced the quote of" : "Quoted"} a website project (${project.kind}): ${input.credits} credits`,
        detail: { kind: project.kind, credits: input.credits, replaced: replaced.length > 0 },
      },
      tx,
    );
    return { ...project, replaced: replaced.length > 0 };
  });
  if (!done) return teamError("Only an unpaid project can be quoted. Extra work after payment is a new request.", "stale");

  await tellClient({
    projectId: done.id,
    key: done.replaced ? "quoteReplaced" : "quote",
    credits: input.credits,
    vars: { title, team: teamVoice(done.assignee) },
    excerpt: scope,
  });
  return { ok: true };
}

/**
 * What a paid quote changes in the workspace, inside the payment's own
 * transaction (actions.ts payWebsiteProject): the stage moves on, the quote
 * message reads "paid", and the payment is a line in the conversation.
 */
export async function recordQuotePaid(tx: Executor, project: { id: string; organizationId: string }, credits: number, at: Date): Promise<void> {
  await tx
    .update(websiteProjects)
    .set({ stage: sql`greatest(${websiteProjects.stage}, ${PAID_STAGE})`, lastMessageAt: at, lastTeamMessageAt: at })
    .where(eq(websiteProjects.id, project.id));
  await tx
    .update(websiteProjectMessages)
    .set({ status: "paid" })
    .where(and(eq(websiteProjectMessages.projectId, project.id), eq(websiteProjectMessages.kind, "quote"), eq(websiteProjectMessages.status, "open")));
  await tx.insert(websiteProjectMessages).values({
    projectId: project.id,
    organizationId: project.organizationId,
    author: "system",
    kind: "progress",
    stage: PAID_STAGE,
    credits,
    createdAt: at,
  });
}

/* ============================================================ approvals */

/** Asks the customer to approve something (a design, a scope, the changes). */
export async function requestApproval(actor: TeamActor, projectId: string, input: { title: string; details?: string | null }): Promise<Outcome> {
  const title = text(input.title, MAX_TITLE_LENGTH);
  if (!title) return teamError("Give the review a title.");
  const details = input.details ? text(input.details, 4000) : null;
  if (input.details?.trim() && !details) return teamError("Please keep it under 4,000 characters.");

  const done = await db.transaction(async (tx) => {
    const project = await locate(tx, actor, projectId);
    if (!project || CLOSED.includes(project.status as WebsiteProjectStatus)) return null;
    const now = new Date();
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: "team",
      userId: actor.userId,
      authorName: teamVoice(project.assignee),
      kind: "approval",
      title,
      details,
      status: "pending",
      createdAt: now,
    });
    await touch(tx, project.id, "team", false, now);
    return project;
  });
  if (!done) return teamError("This project is closed or no longer exists.", "stale");
  await tellClient({ projectId: done.id, key: "approval", vars: { title, team: teamVoice(done.assignee) }, excerpt: details });
  return { ok: true };
}

/** The customer approves, or asks for changes (with what to change). Answered once. */
export async function respondToApproval(actor: ClientActor, messageId: string, input: { approve: boolean; feedback?: string | null }): Promise<Outcome> {
  if (!UUID.test(messageId)) return refuse(actor, "notFound");
  const feedback = input.feedback ? text(input.feedback, MAX_MESSAGE_LENGTH) : null;
  if (!input.approve && !feedback) return refuse(actor, input.feedback && input.feedback.trim() ? "tooLong" : "feedbackEmpty");

  const done = await db.transaction(async (tx) => {
    const now = new Date();
    const [approval] = await tx
      .update(websiteProjectMessages)
      .set({ status: input.approve ? "approved" : "revision", response: feedback, respondedAt: now })
      .where(
        and(
          eq(websiteProjectMessages.id, messageId),
          eq(websiteProjectMessages.organizationId, actor.organizationId),
          eq(websiteProjectMessages.kind, "approval"),
          eq(websiteProjectMessages.status, "pending"),
          eq(websiteProjectMessages.internal, false),
        ),
      )
      .returning({ projectId: websiteProjectMessages.projectId, title: websiteProjectMessages.title });
    if (!approval) return null;
    if (feedback) {
      await tx.insert(websiteProjectMessages).values({
        projectId: approval.projectId,
        organizationId: actor.organizationId,
        author: "client",
        userId: actor.userId,
        kind: "text",
        body: feedback,
        createdAt: now,
      });
    }
    await touch(tx, approval.projectId, "client", false, now);
    const project = await locate(tx, actor, approval.projectId);
    return { ...approval, project };
  });
  if (!done) return refuse(actor, "approvalClosed");

  await emailWebsiteProjectToAdmins({
    organizationId: actor.organizationId,
    kindLabel: KIND_NAMES_EN[done.project && isWebsiteProjectKind(done.project.kind) ? done.project.kind : "new"],
    stage: input.approve ? "approved" : "revision",
    projectName: done.project?.name ?? undefined,
    projectId: done.projectId,
    excerpt: [done.title, feedback].filter(Boolean).join("\n\n"),
  });
  return { ok: true };
}

/* =============================================================== stages */

/**
 * Shares progress and/or moves the stage by hand (the mockups' "Share
 * progress" and "Update milestone" are the same form). Stages past the
 * proposal need the quote paid; the last stage is the handover's.
 */
export async function updateStage(actor: TeamActor, projectId: string, input: { stage: number; details?: string | null }): Promise<Outcome<{ stageChanged: boolean }>> {
  if (!isStage(input.stage)) return teamError("Choose a stage.");
  if (input.stage === FINAL_STAGE) return teamError("Use Complete handover to finish the project.");
  const details = input.details ? text(input.details, 4000) : null;
  if (input.details?.trim() && !details) return teamError("Please keep it under 4,000 characters.");

  const done = await db.transaction(async (tx) => {
    const project = await locate(tx, actor, projectId, true);
    if (!project) return { error: STALE };
    if (CLOSED.includes(project.status as WebsiteProjectStatus)) return { error: "This project is closed." };
    if (input.stage > PROPOSAL_STAGE && project.status !== "paid") return { error: "Work stages start once the quote is paid." };
    const now = new Date();
    const stageChanged = project.stage !== input.stage;
    if (stageChanged) await tx.update(websiteProjects).set({ stage: input.stage, updatedAt: now }).where(eq(websiteProjects.id, project.id));
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: "team",
      userId: actor.userId,
      authorName: teamVoice(project.assignee),
      kind: "progress",
      stage: input.stage,
      details,
      createdAt: now,
    });
    await touch(tx, project.id, "team", false, now);
    await recordAdminAction(
      {
        actorEmail: actor.email,
        action: "website_project.stage",
        targetType: "website_project",
        targetId: project.id,
        organizationId: project.organizationId,
        summary: `Website project stage: ${STAGE_NAMES_EN[trackOf(project.kind)][input.stage]}`,
        detail: { from: project.stage, to: input.stage },
      },
      tx,
    );
    return { project, stageChanged };
  });
  if ("error" in done) return teamError(done.error ?? STALE, "stale");

  const kind = isWebsiteProjectKind(done.project.kind) ? done.project.kind : "new";
  const event: ClientEvent = done.stageChanged
    ? { projectId: done.project.id, key: "stage", vars: { stage: "" }, excerpt: details }
    : { projectId: done.project.id, key: "progress", excerpt: details };
  await tellClientWithStage(event, kind, input.stage, done.project.assignee);
  return { ok: true, stageChanged: done.stageChanged };
}

/** The stage's name has to be in the customer's language: tellClient fills {stage} through this. */
async function tellClientWithStage(event: ClientEvent, kind: WebsiteProjectKind, stage: number, assignee: string | null) {
  await tellClient({ ...event, vars: { ...event.vars, team: teamVoice(assignee) }, stageOf: { track: trackOf(kind), stage } });
}

/**
 * Completes the project: the handover. Paid projects only; sets the final
 * address, the last stage, the order delivered (so Billing reads Delivered)
 * and starts the files' six months (lib/website-projects/retention.ts).
 */
export async function completeHandover(actor: TeamActor, projectId: string, input: { finalUrl?: string | null; notes: string }): Promise<Outcome> {
  const notes = text(input.notes, 4000);
  if (!notes || notes.length < 3) return teamError("Write the handover notes - the customer sees them.");
  let finalUrl: string | null = null;
  if (input.finalUrl?.trim()) {
    finalUrl = cleanProjectUrl(input.finalUrl);
    if (!finalUrl) return teamError("Enter the final website address, like example.com.");
  }

  const done = await db.transaction(async (tx) => {
    const now = new Date();
    const [project] = await tx
      .update(websiteProjects)
      .set({
        status: "fulfilled",
        stage: FINAL_STAGE,
        finalUrl,
        domain: finalUrl ? new URL(finalUrl).hostname.replace(/^www\./, "") : sql`${websiteProjects.domain}`,
        deliveryNote: notes,
        fulfilledAt: now,
        fulfilledBy: actor.email,
        updatedAt: now,
      })
      .where(and(eq(websiteProjects.id, projectId), eq(websiteProjects.status, "paid")))
      .returning({ id: websiteProjects.id, organizationId: websiteProjects.organizationId, kind: websiteProjects.kind, assignee: websiteProjects.assignee });
    if (!project) return null;
    await tx.update(addonPurchases).set({ status: "fulfilled", fulfilledAt: now, updatedAt: now }).where(eq(addonPurchases.id, project.id));
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: "team",
      userId: actor.userId,
      authorName: teamVoice(project.assignee),
      kind: "handover",
      stage: FINAL_STAGE,
      title: finalUrl,
      details: notes,
      createdAt: now,
    });
    await touch(tx, project.id, "team", false, now);
    await recordAdminAction(
      {
        actorEmail: actor.email,
        action: "website_project.fulfilled",
        targetType: "website_project",
        targetId: project.id,
        organizationId: project.organizationId,
        summary: `Completed a website project (${project.kind})`,
        detail: { kind: project.kind, finalUrl },
      },
      tx,
    );
    return project;
  });
  if (!done) return teamError("Only a paid project can be handed over.", "stale");
  await tellClient({ projectId: done.id, key: "handover", excerpt: notes, finalUrl, vars: { team: teamVoice(done.assignee) } });
  return { ok: true };
}

/** Declines before payment, with a reason the customer reads (in the conversation and by email). */
export async function declineProject(actor: TeamActor, projectId: string, reason: string): Promise<Outcome> {
  const note = text(reason, 1000);
  if (!note || note.length < 3) return teamError("Give a short reason - the customer sees it.");
  const done = await db.transaction(async (tx) => {
    const now = new Date();
    const [project] = await tx
      .update(websiteProjects)
      .set({ status: "declined", stage: sql`least(${websiteProjects.stage}, ${PROPOSAL_STAGE})`, declineReason: note, declinedAt: now, declinedBy: actor.email, updatedAt: now })
      .where(and(eq(websiteProjects.id, projectId), inArray(websiteProjects.status, UNPAID)))
      .returning({ id: websiteProjects.id, organizationId: websiteProjects.organizationId, kind: websiteProjects.kind, assignee: websiteProjects.assignee });
    if (!project) return null;
    await tx
      .update(websiteProjectMessages)
      .set({ status: "replaced" })
      .where(and(eq(websiteProjectMessages.projectId, project.id), eq(websiteProjectMessages.kind, "quote"), eq(websiteProjectMessages.status, "open")));
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: "team",
      userId: actor.userId,
      authorName: teamVoice(project.assignee),
      kind: "text",
      body: note,
      createdAt: now,
    });
    await touch(tx, project.id, "team", false, now);
    await recordAdminAction(
      {
        actorEmail: actor.email,
        action: "website_project.declined",
        targetType: "website_project",
        targetId: project.id,
        organizationId: project.organizationId,
        summary: `Declined a website project (${project.kind}): ${note}`,
        detail: { kind: project.kind, reason: note },
      },
      tx,
    );
    return project;
  });
  if (!done) return teamError("Only an unpaid project can be declined.", "stale");
  await tellClient({ projectId: done.id, key: "declined", reason: note, vars: { team: teamVoice(done.assignee) } });
  return { ok: true };
}

/** Names the team member leading the project (shown to the customer as their team). Empty clears it. */
export async function assignProject(actor: TeamActor, projectId: string, name: string): Promise<Outcome> {
  const value = name.trim().slice(0, 80) || null;
  const [project] = await db
    .update(websiteProjects)
    .set({ assignee: value, updatedAt: new Date() })
    .where(eq(websiteProjects.id, projectId))
    .returning({ id: websiteProjects.id, organizationId: websiteProjects.organizationId });
  if (!project) return teamError(STALE, "stale");
  await recordAdminAction({
    actorEmail: actor.email,
    action: "website_project.assigned",
    targetType: "website_project",
    targetId: project.id,
    organizationId: project.organizationId,
    summary: value ? `Website project lead: ${value}` : "Website project lead cleared",
    detail: { assignee: value },
  });
  return { ok: true };
}

/**
 * Edits the brief (name, idea, domain) - the customer or the team, until the
 * project is closed. A line in the conversation says it changed.
 */
export async function updateBrief(actor: ClientActor | TeamActor, projectId: string, input: { name: string; brief: string; domain?: string | null }): Promise<Outcome> {
  const name = text(input.name, 120);
  if (!name) return refuse(actor, "nameMissing");
  const brief = text(input.brief, 4000);
  if (!brief || brief.length < 20) return refuse(actor, "briefShort");
  let domain: string | null = null;
  let url: string | null = null;
  if (input.domain?.trim()) {
    url = cleanProjectUrl(input.domain);
    if (!url) return refuse(actor, "domain");
    domain = new URL(url).hostname.replace(/^www\./, "");
  }
  const done = await db.transaction(async (tx) => {
    const project = await locate(tx, actor, projectId);
    if (!project) return null;
    if (CLOSED.includes(project.status as WebsiteProjectStatus)) return "closed" as const;
    const now = new Date();
    await tx
      .update(websiteProjects)
      .set({ name, brief, domain, ...(project.kind !== "new" ? { existingUrl: url } : {}), updatedAt: now })
      .where(eq(websiteProjects.id, project.id));
    await tx.insert(websiteProjectMessages).values({
      projectId: project.id,
      organizationId: project.organizationId,
      author: actor.side === "client" ? "client" : "system",
      userId: actor.userId,
      kind: "progress",
      title: "brief",
      createdAt: now,
    });
    await touch(tx, project.id, actor.side === "client" ? "client" : "system", false, now);
    return project;
  });
  if (!done) return refuse(actor, "notFound");
  if (done === "closed") return refuse(actor, "closed");
  return { ok: true };
}

/* ============================================================ retention */

/**
 * Deletes the stored files of projects that ended (completed or declined)
 * more than FILE_RETENTION_MONTHS ago (client, 2026-12-08). The rows stay,
 * marked "deleted", so the conversation still says a file was shared; the
 * bytes are gone. Also clears uploads that never finished after a day.
 * Batched; a batch storage refused is left for the next run.
 */
export async function deleteExpiredProjectFiles(now: Date = new Date(), batch = 200): Promise<{ deleted: number; abandoned: number }> {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - FILE_RETENTION_MONTHS);
  const expired = await db
    .select({ id: websiteProjectFiles.id, path: websiteProjectFiles.storagePath })
    .from(websiteProjectFiles)
    .innerJoin(websiteProjects, eq(websiteProjects.id, websiteProjectFiles.projectId))
    .where(
      and(
        ne(websiteProjectFiles.status, "deleted"),
        or(
          and(eq(websiteProjects.status, "fulfilled"), lte(websiteProjects.fulfilledAt, cutoff)),
          and(eq(websiteProjects.status, "declined"), lte(websiteProjects.declinedAt, cutoff)),
        ),
      ),
    )
    .limit(batch);
  let deleted = 0;
  if (expired.length && (await deleteProjectFiles(expired.map((file) => file.path)))) {
    const rows = await db
      .update(websiteProjectFiles)
      .set({ status: "deleted", deletedAt: now, updatedAt: now })
      .where(inArray(websiteProjectFiles.id, expired.map((file) => file.id)))
      .returning({ id: websiteProjectFiles.id });
    deleted = rows.length;
  }

  // An upload started and never finished: nothing points at it.
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const abandonedRows = await db
    .select({ id: websiteProjectFiles.id, path: websiteProjectFiles.storagePath })
    .from(websiteProjectFiles)
    .where(and(eq(websiteProjectFiles.status, "pending"), lte(websiteProjectFiles.createdAt, dayAgo)))
    .limit(batch);
  let abandoned = 0;
  if (abandonedRows.length && (await deleteProjectFiles(abandonedRows.map((file) => file.path)))) {
    const rows = await db
      .delete(websiteProjectFiles)
      .where(and(inArray(websiteProjectFiles.id, abandonedRows.map((file) => file.id)), eq(websiteProjectFiles.status, "pending"), isNull(websiteProjectFiles.deletedAt)))
      .returning({ id: websiteProjectFiles.id });
    abandoned = rows.length;
  }
  return { deleted, abandoned };
}
