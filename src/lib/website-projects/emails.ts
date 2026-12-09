import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import { websiteProjects } from "@/lib/db/schema";
import { emailButton, emailFallback, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { format, plural } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { WEBSITE_PROJECT_WORKSPACE_COPY, type WorkspaceEmailKey } from "@/lib/i18n/website-project-workspace";
import { notify } from "@/lib/notifications/create";
import { siteUrl } from "@/lib/site-url";

import { projectWorkspaceHref } from "./shared";
import type { ProjectTrack } from "./workspace-shared";

/**
 * Telling the customer that the team wrote or moved their project (client,
 * 2026-12-08: an email on every team reply and update - quote sent, approval
 * requested, progress, stage change, handover - in the customer's language,
 * with the existing email layout), and the same as a notice in the app's bell.
 *
 * To the project's contact address (the one the customer gave for it), in
 * the language of the account that asked. Never an internal note: callers
 * only call this for what the customer can see.
 *
 * NEVER THROWS. The message or the change is saved either way; an email that
 * could not be sent is logged, not undone.
 */

export type ClientEvent = {
  projectId: string;
  key: WorkspaceEmailKey;
  /** {title}, {file}, {stage}... The project's name and the team's are filled in here. */
  vars?: Record<string, string>;
  /** Credits, written in the reader's language as {credits}. */
  credits?: number;
  /** The team's words, quoted under the first line (a message, an update, handover notes). */
  excerpt?: string | null;
  finalUrl?: string | null;
  reason?: string | null;
  /** Fills {stage} with this stage's name in the reader's language. */
  stageOf?: { track: ProjectTrack; stage: number };
};

const EXCERPT = 800;

function clip(text: string): string {
  const value = text.trim();
  return value.length > EXCERPT ? `${value.slice(0, EXCERPT - 1).trimEnd()}…` : value;
}

/** What the email and the notice say, in `locale`. Exported for the tests. */
export function composeClientEmail(event: ClientEvent, project: { name: string }, locale: Locale) {
  const copy = WEBSITE_PROJECT_WORKSPACE_COPY[locale];
  const template = copy.email[event.key];
  const credits = event.credits ? plural(getMessages(locale).app.credits.creditsCount, event.credits) : "";
  const stage = event.stageOf ? (copy.stages[event.stageOf.track][event.stageOf.stage] ?? "") : "";
  const vars = { project: project.name, team: copy.teamName, credits, stage, ...event.vars, ...(event.stageOf ? { stage } : {}) };
  const subject = format(template.subject, vars);
  const heading = format(template.heading, vars);
  const first = format(template.body, vars);
  const excerpt = event.excerpt ? clip(event.excerpt) : null;
  const lines = [
    first,
    ...(excerpt ? [excerpt] : []),
    ...(event.finalUrl ? [format(copy.email.finalUrl, { url: event.finalUrl })] : []),
    ...(event.reason ? [format(copy.email.reason, { reason: clip(event.reason) })] : []),
  ];
  const link = `${siteUrl()}${projectWorkspaceHref(event.projectId)}`;
  const html = emailLayout({
    heading,
    preheader: first,
    lang: locale,
    body: [
      emailText(escapeHtml(first)),
      ...(excerpt
        ? [`<blockquote style="margin:0 0 14px 0;padding:10px 14px;border-left:3px solid #ec642e;background-color:#fafafa;font-size:14px;line-height:1.6;color:#3f3f46;white-space:pre-wrap;">${escapeHtml(excerpt)}</blockquote>`]
        : []),
      ...(event.finalUrl ? [emailText(escapeHtml(format(copy.email.finalUrl, { url: event.finalUrl })))] : []),
      ...(event.reason ? [emailText(escapeHtml(format(copy.email.reason, { reason: clip(event.reason) })))] : []),
      emailButton(link, copy.email.open),
      emailFallback(link, copy.email.fallback),
      emailNote(escapeHtml(copy.email.note)),
    ].join(""),
  });
  const text = [...lines, `${copy.email.open}: ${link}`, copy.email.note].join("\n\n");
  return { subject, heading, first, html, text, link };
}

/** The customer's email and in-app notice for one event. */
export async function tellClient(event: ClientEvent): Promise<{ sent: boolean }> {
  try {
    const [project] = await db
      .select({
        organizationId: websiteProjects.organizationId,
        name: websiteProjects.name,
        contactEmail: websiteProjects.contactEmail,
        userId: websiteProjects.userId,
        locale: user.locale,
      })
      .from(websiteProjects)
      .leftJoin(user, eq(user.id, websiteProjects.userId))
      .where(eq(websiteProjects.id, event.projectId))
      .limit(1);
    if (!project) return { sent: false };
    const locale = project.locale && isLocale(project.locale) ? project.locale : DEFAULT_LOCALE;
    const composed = composeClientEmail(event, { name: project.name || "RepGet" }, locale);

    await notify({
      organizationId: project.organizationId,
      type: event.key === "message" || event.key === "file" ? "website.message" : "website.update",
      title: composed.heading,
      body: composed.first,
      href: projectWorkspaceHref(event.projectId),
    });

    const result = await sendEmail({ to: project.contactEmail, subject: composed.subject, html: composed.html, text: composed.text });
    return { sent: result.ok };
  } catch (error) {
    console.error("[website-projects] client email failed", error);
    return { sent: false };
  }
}
