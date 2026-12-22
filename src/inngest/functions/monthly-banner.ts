import { inngest } from "@/inngest/client";
import { MONTHLY_BANNER_EVENT, monthlyBannerEvents } from "@/lib/monthly-banner/events";
import { isMonth, monthOf, MONTHLY_CRON } from "@/lib/monthly-banner/rules";
import { emailMonthlyBanner, makeMonthlyBanner, monthlyCandidates } from "@/lib/monthly-banner/store";
import { monthlyBannerEnabled } from "@/lib/monthly-banner/switch";

/**
 * The monthly banner (client, 22 Dec 2026; docs/monthly-banner.md).
 *
 * monthly-banner-schedule: the 1st of each month, 09:00 UTC. While Admin -> Monthly banners' "Monthly banner and
 * email" is off, nothing is picked. Otherwise this month's websites (lib/monthly-banner/rules.ts), each sent as its
 * own event whose id is the website and the month: sent twice (the cron and the admin's "Make this month's banners
 * now"), it runs once.
 *
 * monthly-banner-make: one website, two at a time across the platform: the banner (no model call, no cost), then its
 * email, each its own step so a retry never makes a second one. The switch is checked again: turned off half-way, the
 * rest stop.
 */

export const monthlyBannerSchedule = inngest.createFunction(
  { id: "monthly-banner-schedule", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: MONTHLY_CRON }] },
  async ({ step, logger }) => {
    // In a step: a replay reads the month of the first run.
    const month = await step.run("month", () => monthOf(new Date()));
    const websiteIds = await step.run("select-websites", async () => ((await monthlyBannerEnabled()) ? monthlyCandidates(month) : null));
    if (websiteIds === null) {
      logger.info({ month }, "Monthly banner: switched off, nothing made");
      return { month, switchedOff: true, queued: 0 };
    }
    const events = monthlyBannerEvents(websiteIds, month);
    // Inngest takes a few hundred events per call: sent in slices.
    for (let i = 0; i < events.length; i += 200) await step.sendEvent(`queue-${i / 200}`, events.slice(i, i + 200));
    logger.info({ month, queued: events.length }, "Monthly banner: this month's websites");
    return { month, switchedOff: false, queued: events.length };
  },
);

export const monthlyBannerMake = inngest.createFunction(
  { id: "monthly-banner-make", retries: 2, concurrency: { limit: 2 }, triggers: [{ event: MONTHLY_BANNER_EVENT }] },
  async ({ event, step, logger }) => {
    const data = (event?.data ?? {}) as { websiteId?: unknown; month?: unknown };
    if (typeof data.websiteId !== "string" || !isMonth(data.month)) return { outcome: "invalid" };
    const { websiteId, month } = data as { websiteId: string; month: string };
    const made = await step.run("make", () => makeMonthlyBanner(websiteId, month));
    if (made.status === "skipped") {
      logger.info({ websiteId, month, reason: made.reason }, "Monthly banner skipped");
      return made;
    }
    const email = await step.run("email", () => emailMonthlyBanner(made.bannerId));
    logger.info({ websiteId, month, banner: made.status, email: email.status }, "Monthly banner");
    return { ...made, email: email.status };
  },
);
