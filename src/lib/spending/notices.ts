import { and, eq, inArray, isNull, lt } from "drizzle-orm";

import { adminEmails } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { serviceSpendNotices } from "@/lib/db/schema";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";
import { periodEnd, periodKey, SERVICE_LABEL, type ServiceId, type SpendWindow } from "@/lib/spending/services";

/**
 * What the team hears about a service's spending: one email at 80% of a
 * limit, one when it is reached, and one a day while the service itself
 * refuses because of the limit in its own account. The row in
 * service_spend_notices is claimed before the email goes out, so of many
 * servers noticing at once one sends it; a claim never sent is taken over.
 */
export type SpendNotice = {
  service: ServiceId;
  kind: "warning" | "reached" | "provider_limit";
  window: SpendWindow;
  spentUsd?: number;
  limitUsd?: number;
  /** The service's own words. */
  detail?: string;
  now: Date;
};

const TAKE_OVER_MS = 10 * 60 * 1000;
/** How often a server writes down that a service still refuses. */
const SEEN_EVERY_MS = 5 * 60 * 1000;

/** What this server already handled, so a limit that stays reached costs no query per call. */
const handled = new Map<string, number>();
export const forgetNotices = () => handled.clear();

const usd = (value: number | undefined) => `$${(value ?? 0).toFixed(2)}`;

function message(notice: SpendNotice): { subject: string; heading: string; lines: string[] } {
  const name = SERVICE_LABEL[notice.service];
  const limit = `${notice.window === "day" ? "daily" : "monthly"} limit of ${usd(notice.limitUsd)}`;
  const until = `${periodEnd(notice.window, notice.now).toISOString().slice(0, 10)} at 00:00 UTC`;
  if (notice.kind === "warning") {
    return {
      subject: `${name}: 80% of the ${notice.window === "day" ? "daily" : "monthly"} limit is used`,
      heading: "A spending limit is nearly reached",
      lines: [`${name} has cost ${usd(notice.spentUsd)} of its ${limit}.`, "Nothing has stopped. When the limit is reached, RepGet makes no new paid calls to this service until it starts again or you raise the limit."],
    };
  }
  if (notice.kind === "reached") {
    return {
      subject: `${name}: the ${notice.window === "day" ? "daily" : "monthly"} limit is reached`,
      heading: "A spending limit is reached",
      lines: [
        `${name} has cost ${usd(notice.spentUsd)}, and its ${limit} is reached.`,
        `RepGet makes no new paid calls to this service until ${until}, or until you raise the limit. Articles wait and continue by themselves; customers see a short message where a tool cannot answer now.`,
      ],
    };
  }
  return {
    subject: `${name} refuses RepGet's requests: the limit in its account is reached`,
    heading: "The limit at the provider is reached",
    lines: [
      `${name} answers that the usage limit, or the credit, of RepGet's account there is used up. This limit is set in the provider's own account, not in RepGet.`,
      "Articles wait and are tried again by themselves. Raise the limit or add credit in the provider's account to continue sooner.",
    ],
  };
}

/** Records the notice and emails the team, once per service, kind and period. Never throws. */
export async function announce(notice: SpendNotice): Promise<void> {
  const { service, kind, now } = notice;
  const period = periodKey(notice.window, now);
  // With the limit: another server may have handled this period under the limit before it was changed.
  const key = `${service}:${kind}:${period}:${notice.limitUsd ?? ""}`;
  const last = handled.get(key);
  if (last !== undefined && (kind !== "provider_limit" || now.getTime() - last < SEEN_EVERY_MS)) return;
  handled.set(key, now.getTime());
  try {
    const once = and(eq(serviceSpendNotices.service, service), eq(serviceSpendNotices.kind, kind), eq(serviceSpendNotices.period, period));
    const inserted = await db
      .insert(serviceSpendNotices)
      .values({
        service, kind, period, spentUsd: notice.spentUsd?.toFixed(4) ?? null, limitUsd: notice.limitUsd?.toFixed(2) ?? null,
        detail: notice.detail ?? null, claimedAt: now, lastSeenAt: now, createdAt: now,
      })
      .onConflictDoNothing({ target: [serviceSpendNotices.service, serviceSpendNotices.kind, serviceSpendNotices.period] })
      .returning({ id: serviceSpendNotices.id });
    if (inserted.length === 0) {
      if (kind === "provider_limit") await db.update(serviceSpendNotices).set({ lastSeenAt: now }).where(once);
      const taken = await db
        .update(serviceSpendNotices)
        .set({ claimedAt: now })
        .where(and(once, isNull(serviceSpendNotices.emailedAt), lt(serviceSpendNotices.claimedAt, new Date(now.getTime() - TAKE_OVER_MS))))
        .returning({ id: serviceSpendNotices.id });
      if (taken.length === 0) return;
    }
    if (await emailTeam(notice, key)) await db.update(serviceSpendNotices).set({ emailedAt: now }).where(once);
    // Not sent: tried again by a later call, once the claim is old enough.
    else handled.delete(key);
  } catch (error) {
    handled.delete(key);
    console.error(`[spending] the notice ${key} could not be handled`, error instanceof Error ? error.message : error);
  }
}

async function emailTeam(notice: SpendNotice, key: string): Promise<boolean> {
  const to = adminEmails();
  const { subject, heading, lines } = message(notice);
  const link = `${siteUrl()}/admin/spending`;
  const html = emailLayout({
    heading,
    preheader: subject,
    body: [...lines.map((line) => emailText(escapeHtml(line))), emailButton(link, "Open Spending"), emailNote("Sent to ADMIN_EMAILS once for each service, limit and period.")].join(""),
  });
  const text = [...lines, `Admin: ${link}`].join("\n\n");
  let sent = 0;
  for (const address of to) {
    const result = await sendEmail({ to: address, subject, html, text, idempotencyKey: `spend-notice:${key}:${address}` });
    if (result.ok) sent += 1;
  }
  return sent > 0;
}

/** A limit was changed: the new one gets its own two emails. */
export async function forgetLimitNotices(service: ServiceId, now: Date, executor: Pick<typeof db, "delete"> = db): Promise<void> {
  await executor
    .delete(serviceSpendNotices)
    .where(
      and(
        eq(serviceSpendNotices.service, service),
        inArray(serviceSpendNotices.kind, ["warning", "reached"]),
        inArray(serviceSpendNotices.period, [periodKey("day", now), periodKey("month", now)]),
      ),
    );
  handled.clear();
}
