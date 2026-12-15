import "server-only";

import { eq } from "drizzle-orm";

import { adminEmails } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { organization } from "@/lib/db/schema";
import { emailButton, emailLayout, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";

/**
 * Tells the administrators a website project needs them: a new request, a
 * new message or file from the customer, an answer to a review, or a paid
 * quote (Dec 8 ticket: admins get an email, and the inbox's count, on new
 * requests and new client messages). As with a service bought with credits
 * (lib/addons/notify.ts), nothing else would: no card payment shows up in
 * Stripe. English, like the admin screens. Never throws: what the customer
 * did is recorded either way.
 */
export type AdminProjectEvent = {
  organizationId: string;
  kindLabel: string;
  stage: "requested" | "paid" | "message" | "approved" | "revision";
  credits?: number;
  projectName?: string;
  projectId?: string;
  /** The customer's words (their brief, a message, review feedback), quoted. */
  excerpt?: string | null;
  /** A file the customer shared (stage "message"): named in the email's line, never quoted as if they wrote it. */
  fileName?: string | null;
};

const EXCERPT = 600;

/** What the administrators' email says. Exported for the tests. */
export function composeAdminEmail(event: AdminProjectEvent, workspaceName: string) {
  const who = event.projectName ? `${event.projectName} (${workspaceName})` : workspaceName;
  const link = `${siteUrl()}/admin/website-projects${event.projectId ? `?project=${encodeURIComponent(event.projectId)}` : ""}`;
  const words: Record<AdminProjectEvent["stage"], { heading: string; subject: string; line: string; next: string }> = {
    requested: {
      heading: "New website request",
      subject: `New request: ${event.kindLabel} (${who})`,
      line: `${who} opened a project: ${event.kindLabel}.`,
      next: "Reply in the project chat, agree the scope and send the proposal.",
    },
    paid: {
      heading: "Website project paid",
      subject: `Paid: ${event.kindLabel} (${who})`,
      line: `${who} paid ${event.credits} credits: ${event.kindLabel}.`,
      next: "Start the work, share progress in the chat, and complete the handover when it is done.",
    },
    message: event.fileName
      ? {
          heading: "New file from a client",
          subject: `New file: ${who}`,
          line: `${who} shared a file in their ${event.kindLabel.toLowerCase()} project: ${event.fileName}`,
          next: "Open the project chat to see it.",
        }
      : {
          heading: "New message from a client",
          subject: `New message: ${who}`,
          line: `${who} wrote in their ${event.kindLabel.toLowerCase()} project.`,
          next: "Reply in the project chat.",
        },
    approved: {
      heading: "Review approved",
      subject: `Approved: ${who}`,
      line: `${who} approved a review in their ${event.kindLabel.toLowerCase()} project.`,
      next: "Move the project on when you are ready.",
    },
    revision: {
      heading: "Changes requested",
      subject: `Changes requested: ${who}`,
      line: `${who} asked for changes in their ${event.kindLabel.toLowerCase()} project.`,
      next: "Read the feedback in the project chat.",
    },
  };
  const chosen = words[event.stage];
  const excerpt = event.excerpt?.trim() ? (event.excerpt.trim().length > EXCERPT ? `${event.excerpt.trim().slice(0, EXCERPT - 1)}…` : event.excerpt.trim()) : null;
  const html = emailLayout({
    heading: chosen.heading,
    preheader: chosen.line,
    body: [
      emailText(escapeHtml(chosen.line)),
      ...(excerpt
        ? [`<blockquote style="margin:0 0 14px 0;padding:10px 14px;border-left:3px solid #ec642e;background-color:#fafafa;font-size:14px;line-height:1.6;color:#3f3f46;white-space:pre-wrap;">${escapeHtml(excerpt)}</blockquote>`]
        : []),
      emailText(chosen.next),
      emailButton(link, "Open the project"),
    ].join(""),
  });
  const text = [chosen.line, ...(excerpt ? [excerpt] : []), chosen.next, link].join("\n\n");
  return { subject: chosen.subject, html, text, link };
}

export async function emailWebsiteProjectToAdmins(event: AdminProjectEvent): Promise<{ sent: number }> {
  const to = adminEmails();
  if (to.length === 0) return { sent: 0 };
  try {
    const [workspace] = await db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, event.organizationId))
      .limit(1);
    const composed = composeAdminEmail(event, workspace?.name ?? event.organizationId);
    let sent = 0;
    for (const address of to) {
      const result = await sendEmail({ to: address, subject: composed.subject, html: composed.html, text: composed.text });
      if (result.ok) sent += 1;
    }
    return { sent };
  } catch (error) {
    console.error("[website-projects] admin notification failed", error);
    return { sent: 0 };
  }
}
