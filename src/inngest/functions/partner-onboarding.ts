import { inngest } from "@/inngest/client";
import { sendApplicationNotice } from "@/lib/partners/application/use-cases/application-notices";
import { sendCashNoticeBatch } from "@/lib/partners/application/use-cases/cash-notice";
import { sendWelcome } from "@/lib/partners/application/use-cases/review-application";
import { partnerDeps } from "@/lib/partners/server";

/** A bound on one run (10 partners a batch); anyone left is still counted on the admin page. */
const MAX_NOTICE_BATCHES = 200;

/**
 * The partner welcome email, recorded in the outbox by the approval
 * (lib/partners/application/use-cases/review-application.ts) under a stable
 * id - so a retried approval is one job, and the email is claimed before it
 * is sent, so a retried job is one email.
 */
export const partnerWelcome = inngest.createFunction(
  { id: "partner-welcome", retries: 5, triggers: [{ event: "partners/welcome.send" }] },
  async ({ event, step }) => {
    const partnerId = String((event.data as { partnerId?: unknown }).partnerId ?? "");
    return step.run("send-welcome", async () => {
      const result = await sendWelcome(partnerDeps(), partnerId);
      return result.ok ? result.value : `skipped:${result.reason}`;
    });
  },
);

/**
 * The one email telling every active partner that they are now paid in money
 * (cash-notice.ts), started by an administrator. In small batches with a
 * pause, one run at a time. Each batch checks again that cash is being paid,
 * and claims each partner before sending, so a repeated step never sends
 * twice. Addresses the mailer refused are tried once more at the end; any
 * still refused stay "not told yet" on Admin -> Affiliate program.
 */
export const partnerCashNotice = inngest.createFunction(
  { id: "partner-cash-notice", retries: 3, concurrency: { limit: 1 }, triggers: [{ event: "partners/cash-notice.send" }] },
  async ({ step }) => {
    let sent = 0;
    let failed: string[] = [];
    for (const pass of ["first", "again"]) {
      const tried: string[] = [];
      for (let batch = 0; batch < MAX_NOTICE_BATCHES; batch += 1) {
        const result = await step.run(`${pass}-${batch}`, () => sendCashNoticeBatch(partnerDeps(), { exclude: tried }));
        sent += result.sent;
        tried.push(...result.failed);
        if (result.stopped) return { sent, failed: tried.length, stopped: true };
        if (result.left === 0) break;
        await step.sleep(`${pass}-pause-${batch}`, "10s");
      }
      failed = tried;
      if (failed.length === 0) break;
      if (pass === "first") await step.sleep("before-trying-again", "10m");
    }
    return { sent, failed: failed.length, stopped: false };
  },
);

/**
 * The emails about an application (application-notices.ts): each
 * administrator hears that one is waiting, and an applicant hears when it was
 * not approved. One step per address, so a retry never repeats an email that
 * went out.
 */
export const partnerApplicationNotice = inngest.createFunction(
  { id: "partner-application-notice", retries: 5, triggers: [{ event: "partners/application.notify" }] },
  async ({ event, step }) => {
    const data = event.data as { applicationId?: unknown; stage?: unknown };
    const applicationId = String(data.applicationId ?? "");
    if (data.stage === "rejected") {
      return { sent: await step.run("tell-applicant", () => sendApplicationNotice(partnerDeps(), { applicationId, stage: "rejected" })) };
    }
    const admins = await step.run("administrators", () => partnerDeps().settings.adminEmails?.() ?? []);
    let sent = 0;
    for (const [index, only] of admins.entries()) {
      sent += await step.run(`tell-administrator-${index}`, () => sendApplicationNotice(partnerDeps(), { applicationId, stage: "submitted", only }));
    }
    return { sent };
  },
);
