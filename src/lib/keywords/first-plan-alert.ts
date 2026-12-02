import "server-only";

import { and, eq } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin/audit";
import { adminEmails } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { adminAuditLog, organization, websites } from "@/lib/db/schema";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";

/**
 * A new website whose automatic first content plan gave up (FIRST_PLAN_ATTEMPTS
 * research runs, no plan - lib/keywords/first-plan.ts) is a customer with a
 * plan and nothing written: the team is emailed ONCE, with the website's admin
 * row, instead of finding it on the Websites list days later (production
 * check, 2026-12-02: a Free website added 21 Nov with an empty analysis and
 * no plan).
 *
 * Once: the email is recorded in the admin audit log (actor "RepGet"), and a
 * website with that record is not emailed again. Never throws.
 */
export const GAVE_UP_ACTION = "first_plan.gave_up_alert";

export async function alertTeamFirstPlanGaveUp(websiteId: string): Promise<boolean> {
  const to = adminEmails();
  if (to.length === 0) return false;
  try {
    const [done] = await db
      .select({ id: adminAuditLog.id })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, GAVE_UP_ACTION), eq(adminAuditLog.targetId, websiteId)))
      .limit(1);
    if (done) return false;

    const [site] = await db
      .select({ domain: websites.domain, organizationId: websites.organizationId, workspace: organization.name })
      .from(websites)
      .innerJoin(organization, eq(organization.id, websites.organizationId))
      .where(eq(websites.id, websiteId))
      .limit(1);
    if (!site) return false;

    // Recorded first: two sweeps never both email.
    await recordAdminAction({
      actorEmail: "RepGet",
      action: GAVE_UP_ACTION,
      targetType: "website",
      targetId: websiteId,
      organizationId: site.organizationId,
      summary: `The first content plan of ${site.domain} gave up; the team was emailed`,
    });

    const link = `${siteUrl()}/admin/websites?q=${encodeURIComponent(site.domain)}`;
    const subject = `No first content plan: ${site.domain}`;
    const lead = "A new website has a plan but RepGet could not build its first content plan: its keyword research ran three times and brought nothing to write. Nothing is written until somebody looks at it.";
    const html = emailLayout({
      heading: "A new website has no content plan",
      preheader: subject,
      body: [
        emailText(lead),
        emailText(`<strong>${escapeHtml(site.domain)}</strong><br>${escapeHtml(site.workspace)}`),
        emailText("Check its analysis (industry, language, country) on its website page, then start its research from the Content page."),
        emailButton(link, "Open in Admin -> Websites"),
        emailNote("Sent once per website to ADMIN_EMAILS."),
      ].join(""),
    });
    const text = [lead, `${site.domain} - ${site.workspace}`, `Admin: ${link}`].join("\n\n");
    let sent = 0;
    for (const address of to) {
      const result = await sendEmail({ to: address, subject, html, text, idempotencyKey: `first-plan-gave-up:${websiteId}:${address}` });
      if (result.ok) sent += 1;
    }
    return sent > 0;
  } catch (error) {
    console.error("[first-plan] team alert failed", websiteId, error);
    return false;
  }
}
