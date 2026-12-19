import { Sparkles } from "lucide-react";
import type { Metadata } from "next";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DEC12_S4_COPY } from "@/lib/i18n/dec12-s4";
import { getOpportunitiesAdmin, type OpportunitiesAdmin } from "@/lib/opportunities/admin-actions";
import type { AdminFilters } from "@/lib/opportunities/service";
import { MAX_DAILY_LIMIT, MAX_MIN_AGE_DAYS, MAX_RUN_CAP_CENTS } from "@/lib/opportunities/settings";
import { afterMobilePathOf, isOpportunityKind, isOpportunityStatus, OPPORTUNITY_KINDS, OPPORTUNITY_STATUSES, isTestRow, opportunityImageHref, proofPictureOf, type OpportunityStatus } from "@/lib/opportunities/shared";

import { AdminFacts, AdminPage, AdminPageHeader, AdminSection, AdminStat } from "../_ui/page";
import { AdminEmpty } from "../_ui/states";
import { AdminStatus, type StatusTone } from "../_ui/status";
import { AdminTableCard } from "../_ui/table";
import { AdminToolbar, type ToolbarFilter } from "../_ui/toolbar";
import { Pagination } from "../pagination";
import { KindPriceForm, NumberSetting, RowActions, RunTodayButton, ScanWebsiteForm, SettingSwitch } from "./opportunity-controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website opportunities" };

const BASE = "/admin/opportunities";
const PAGE_SIZE = 50;
const KIND_NAMES = DEC12_S4_COPY.en.kinds;
const PLANS = ["paid", "trial", "free", "none"] as const;

const STATUS_TONE: Record<OpportunityStatus, StatusTone> = {
  detected: "pending",
  ready: "info",
  notified: "info",
  viewed: "info",
  interested: "warning",
  requested: "success",
  snoozed: "neutral",
  dismissed: "neutral",
  fixed: "success",
  expired: "neutral",
};

const FILTERS: ToolbarFilter[] = [
  { param: "status", label: "Status", allValue: "all", options: [{ value: "all", label: "Every status" }, ...OPPORTUNITY_STATUSES.map((status) => ({ value: status, label: status }))] },
  { param: "kind", label: "Kind", allValue: "all", options: [{ value: "all", label: "Every kind" }, ...OPPORTUNITY_KINDS.map((kind) => ({ value: kind, label: KIND_NAMES[kind] }))] },
  { param: "plan", label: "Plan", allValue: "all", options: [{ value: "all", label: "Every plan" }, ...PLANS.map((plan) => ({ value: plan, label: plan === "none" ? "No plan" : plan }))] },
];

const count = (value: number) => new Intl.NumberFormat("en").format(value);
const usd = (cents: number) => new Intl.NumberFormat("en", { style: "currency", currency: "USD" }).format(cents / 100);
const when = (date: Date | null) => (date ? new Date(date).toISOString().slice(0, 16).replace("T", " ") : "—");
/** How a scan ended, in words. */
const OUTCOMES: Record<string, string> = {
  found: "Found",
  nothing: "Nothing to offer",
  duplicate: "Nothing new",
  disabled: "Switched off",
  opted_out: "Owner stopped suggestions",
  no_keys: "Keys missing",
  no_screenshot: "No screenshot",
  cost_cap: "Cost cap reached",
  ai_unusable: "AI answer not usable",
  unreachable: "Website not reachable",
  not_found: "Website gone",
  not_a_website: "Not a website - skipped",
};
const TRIGGERS: Record<string, string> = { cron: "Daily job", admin: "Administrator", event: "Event", test: "Test only" };
const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const websites = (n: number) => `${count(n)} ${n === 1 ? "website" : "websites"}`;

/** What "Run today's scans now" would do, before it is pressed. */
function todayText(today: OpportunitiesAdmin["today"]): string {
  if (!today) return "Could not be read just now. Reload the page.";
  const due = `${websites(today.eligible)} due in all.`;
  if (today.why) return today.reason === "nobody_eligible" ? today.why : `${today.why} ${due}`;
  const queued = today.alreadyQueued ? ` ${count(today.alreadyQueued)} already queued today.` : "";
  return `${websites(today.toQueue)} would be scanned now.${queued} ${due} ${count(today.usedToday)} of ${count(today.dailyLimit)} looked at today.`;
}

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/**
 * Admin -> Website opportunities (Daniel, 12 Dec ticket). What the daily
 * job found on customers' websites, what each costs and how far the
 * customer went (notified -> viewed -> requested -> quoted -> paid), with
 * the global switch (default OFF), a switch, price and delivery time per
 * kind, the websites-per-day number and the cost cap per run. Nothing on
 * this page makes an AI call or a screenshot; "Regenerate", "Look now" and
 * "Run today's scans now" queue the job.
 */
export default async function OpportunitiesAdminPage({ searchParams }: PageProps<"/admin/opportunities">) {
  const params = await searchParams;
  const status = one(params.status);
  const kind = one(params.kind);
  const plan = one(params.plan);
  const page = Math.max(1, Number(one(params.page)) || 1);
  const filters: AdminFilters = {
    status: status && isOpportunityStatus(status) ? status : undefined,
    kind: kind && isOpportunityKind(kind) ? kind : undefined,
    plan: plan && (PLANS as readonly string[]).includes(plan) ? (plan as AdminFilters["plan"]) : "all",
    page,
  };
  const data = await getOpportunitiesAdmin(filters);
  const { funnel, settings, keys, today, lastScan, runs } = data;
  const filtering = Boolean(filters.status || filters.kind || filters.plan !== "all");
  const listParams: Record<string, string | undefined> = { status: filters.status, kind: filters.kind, plan: filters.plan === "all" ? undefined : filters.plan };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Website opportunities"
        description="Problems RepGet found on customers' websites, each shown with its proof and how we fix it, with a link into a website project. Every problem is listed in the customer's dashboard, biggest first; up to three are emailed, one a week, until they answer. Rules find and measure the problem; one AI call per website writes the words. No scores and no reports reach the customer."
      />

      <AdminSection
        id="switches"
        title="Switches"
        description="Off by default. While off, nothing is looked at, nothing is shown to customers and no email goes out; what was already found stays here."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <AdminFacts
            items={[
              {
                label: "Website opportunities",
                value: (
                  <div className="flex items-center gap-3">
                    <SettingSwitch
                      label="Website opportunities"
                      checked={settings.enabled}
                      setting="enabled"
                      confirmOn="Switch website opportunities on? Customers see what was found on their websites, and the websites you pick below are looked at."
                      confirmOff="Switch website opportunities off? Customers stop seeing them at once."
                    />
                    <span className="text-sm text-muted-foreground">{settings.enabled ? "On" : "Off"}</span>
                  </div>
                ),
              },
              {
                label: "Automatic scans for customers",
                value: (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3">
                      <SettingSwitch
                        label="Automatic scans for customers"
                        checked={settings.automatic}
                        setting="automatic"
                        confirmOn="Switch automatic scans on? From the next 06:20 UTC run, customers' websites are looked at (screenshots + one AI call each) and their owners get a notice and up to three emails, one a week."
                        confirmOff="Switch automatic scans off? No new website is looked at and the weekly emails stop. What was found stays in the dashboards."
                      />
                      <span className="text-sm text-muted-foreground">{settings.automatic ? "On" : "Off"}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Off: only the websites you pick on the right are looked at (their owner gets the notice and the email).</p>
                  </div>
                ),
              },
              {
                label: "Websites per day",
                value: <NumberSetting label="Websites per day" unit="websites" value={settings.dailyLimit} max={MAX_DAILY_LIMIT} setting="daily_limit" />,
              },
              {
                label: "Days after sign-up before the first scan",
                value: <NumberSetting label="Days after sign-up before the first scan" unit="days" value={settings.minAgeDays} max={MAX_MIN_AGE_DAYS} setting="min_age" />,
              },
              {
                label: "Cost cap per website",
                value: <NumberSetting label="Cost cap per website" unit="US cents" value={settings.runCapCents} max={MAX_RUN_CAP_CENTS} setting="run_cap" />,
              },
            ]}
          />
          <AdminFacts
            items={[
              { label: "Screenshots (ScreenshotOne)", value: <KeyStatus ok={keys.screenshot} name="SCREENSHOTONE_ACCESS_KEY + SCREENSHOTONE_SECRET_KEY" /> },
              { label: "Page speed (Google)", value: <KeyStatus ok={keys.pagespeed} name="PAGESPEED_API_KEY" optional /> },
              { label: "AI", value: <KeyStatus ok={keys.ai} name="ANTHROPIC_API_KEY" /> },
              { label: "Look at one website now", value: <ScanWebsiteForm /> },
              {
                label: "Today's scans",
                value: (
                  <div className="space-y-1.5">
                    <p className="text-sm">{todayText(today)}</p>
                    <RunTodayButton count={today?.toQueue ?? 0} />
                  </div>
                ),
              },
              {
                label: "Last automatic scan",
                value: lastScan
                  ? `${when(lastScan.at)} UTC: ${websites(lastScan.websites)} looked at, ${count(lastScan.found)} with a finding${lastScan.failed ? `, ${count(lastScan.failed)} failed` : ""}`
                  : "None yet: the daily job (06:20 UTC) has not looked at any website.",
              },
            ]}
          />
        </div>
      </AdminSection>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <AdminStat label="Found, last 90 days" value={count(funnel.detected)} hint={`${count(funnel.runs)} websites looked at`} />
        <AdminStat label="Notified" value={count(funnel.notified)} hint={share(funnel.notified, funnel.detected)} />
        <AdminStat label="Viewed" value={count(funnel.viewed)} hint={share(funnel.viewed, funnel.notified)} />
        <AdminStat label="Requested" value={count(funnel.requested)} hint={share(funnel.requested, funnel.viewed)} />
        <AdminStat label="Quoted / paid" value={`${count(funnel.quoted)} / ${count(funnel.paid)}`} hint="From the website project" href="/admin/website-projects?kind=improvements" />
        <AdminStat label="Cost" value={usd(funnel.costCents)} hint={funnel.runs ? `${usd(funnel.costCents / funnel.runs)} per website` : "Screenshots + AI"} />
      </div>

      <AdminSection
        id="kinds"
        title="Kinds and prices"
        description="Each kind can be switched on and off. The deeper checks start off: try them with Test only, then switch on the ones that are right. A price shows on the customer's page as a fixed price (whole euros, with the delivery days); empty hides the price and the customer asks for a quote."
        bodyClassName="p-0"
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind</TableHead>
              <TableHead>On</TableHead>
              <TableHead>Price / delivery days</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {OPPORTUNITY_KINDS.map((item) => (
              <TableRow key={item}>
                <TableCell>
                  <span className="font-medium">{KIND_NAMES[item]}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{item}</span>
                </TableCell>
                <TableCell>
                  <SettingSwitch
                    label={KIND_NAMES[item]}
                    checked={settings.kinds[item]}
                    setting="kind"
                    kind={item}
                  />
                </TableCell>
                <TableCell>
                  <KindPriceForm kind={item} name={KIND_NAMES[item]} euros={settings.prices[item]?.euros ?? null} days={settings.prices[item]?.days ?? null} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AdminSection>

      <AdminSection id="runs" title="Last scans" description="The last 20, newest first: how each ended, and what the speed test measured. A test only scan tells nobody." bodyClassName="p-0">
        {runs && runs.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started (UTC)</TableHead>
                <TableHead>Website</TableHead>
                <TableHead>Started by</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{when(run.startedAt)}</TableCell>
                  <TableCell className="font-medium">{run.domain}</TableCell>
                  <TableCell className="text-xs">{TRIGGERS[run.trigger] ?? run.trigger}</TableCell>
                  <TableCell>
                    <AdminStatus
                      tone={run.status === "failed" ? "danger" : run.status === "running" ? "pending" : run.outcome === "found" ? "success" : "neutral"}
                      label={run.status === "running" ? "Running" : `${OUTCOMES[run.outcome ?? ""] ?? run.outcome ?? run.status}${run.outcome === "found" ? ` (${count(run.findings)})` : ""}`}
                      icon={null}
                    />
                  </TableCell>
                  <TableCell className="max-w-96 text-xs whitespace-normal text-muted-foreground">
                    <span className="line-clamp-2 break-words" title={run.note ?? undefined}>
                      {run.note ?? "—"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">{usd(run.costCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="px-4 py-6 text-sm text-muted-foreground">{runs ? "No scan yet." : "Could not be read just now. Reload the page."}</p>
        )}
      </AdminSection>

      <AdminSection id="found" title="Found" description="Newest first. The pictures open in a new tab (signed, five minutes); Email shows the customer's email as it is sent, without sending it.">
        <div className="space-y-3">
          <AdminToolbar filters={FILTERS} resultLabel={`${count(data.total)} ${data.total === 1 ? "opportunity" : "opportunities"}`} />
          {data.notWebsites.findings > 0 ? (
            <p className="text-xs text-muted-foreground">
              {`Not a website - skipped: ${data.notWebsites.domains.join(", ")}. Social pages and share links are not looked at, emailed or listed (${count(data.notWebsites.findings)} earlier ${data.notWebsites.findings === 1 ? "finding" : "findings"} hidden).`}
            </p>
          ) : null}
          {data.rows.length === 0 ? (
            <AdminEmpty
              filtering={filtering}
              icon={Sparkles}
              noun="opportunities"
              clearHref={BASE}
              title="Nothing found yet"
              description={settings.enabled ? "The daily job runs at 06:20 UTC; what it finds appears here." : "Switch website opportunities on above; the daily job runs at 06:20 UTC."}
            />
          ) : (
            <AdminTableCard
              footer={<Pagination page={page} pageSize={PAGE_SIZE} total={data.total} params={listParams} basePath={BASE} />}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Found</TableHead>
                    <TableHead>Website</TableHead>
                    <TableHead>What the customer sees</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Pictures</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row) => {
                    const statusValue = isOpportunityStatus(row.status) ? row.status : "detected";
                    const kindName = isOpportunityKind(row.kind) ? KIND_NAMES[row.kind] : row.kind;
                    const label = `${kindName} on ${row.domain}`;
                    return (
                      <TableRow key={row.id} id={`o-${row.id}`}>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{when(row.detectedAt)}</TableCell>
                        <TableCell>
                          <a href={`/admin/websites?q=${encodeURIComponent(row.domain)}`} className="font-medium hover:underline">
                            {row.domain}
                          </a>
                          <span className="block text-xs text-muted-foreground">{row.plan === "none" ? "No plan" : row.plan} · {row.locale}</span>
                        </TableCell>
                        <TableCell className="max-w-96 whitespace-normal">
                          <span className="block text-xs font-medium text-muted-foreground">{kindName}</span>
                          <span className="block font-medium">{row.headline ?? "—"}</span>
                          {row.problem ? <span className="mt-0.5 block text-xs text-muted-foreground">{row.problem}</span> : null}
                          {row.solution ? <span className="mt-0.5 block text-xs">{row.solution}</span> : null}
                          <a href={row.pageUrl} target="_blank" rel="noreferrer noopener" className="mt-0.5 block truncate text-xs text-muted-foreground hover:underline">
                            {row.pageUrl}
                          </a>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <AdminStatus tone={STATUS_TONE[statusValue]} label={statusValue} icon={null} />
                            {isTestRow(row) ? <AdminStatus tone="neutral" label="test only" icon={null} title="Found by a test scan: the customer does not see it and was not told" /> : row.suppressed ? <AdminStatus tone="danger" label="hidden" icon={null} title="Hidden from the customer by an administrator" /> : null}
                            {row.projectId ? (
                              <a href={`/admin/website-projects?project=${row.projectId}`} className="text-xs hover:underline">
                                Project{row.projectStatus ? `: ${row.projectStatus.replace("_", " ")}` : ""}
                              </a>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5 text-xs">
                            {proofPictureOf(row) ? <PictureLink href={opportunityImageHref(row.id, "proof")} label="Proof" /> : null}
                            {row.beforeDesktopPath ? <PictureLink href={opportunityImageHref(row.id, "before")} label="Before" /> : null}
                            {row.beforeMobilePath ? <PictureLink href={opportunityImageHref(row.id, "before_mobile")} label="Before, phone" /> : null}
                            {row.afterPath ? <PictureLink href={opportunityImageHref(row.id, "after")} label="New section" /> : null}
                            {afterMobilePathOf(row) ? <PictureLink href={opportunityImageHref(row.id, "after_mobile")} label="After, phone" /> : null}
                            {!proofPictureOf(row) && !row.beforeDesktopPath && !row.afterPath ? <span className="text-muted-foreground">No pictures</span> : null}
                            <PictureLink href={`${BASE}/${row.id}/email`} label="Email" />
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{usd(row.aiCostCents)}</TableCell>
                        <TableCell>
                          <RowActions id={row.id} suppressed={row.suppressed} fixed={row.status === "fixed"} test={isTestRow(row)} label={label} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </AdminTableCard>
          )}
        </div>
      </AdminSection>
    </AdminPage>
  );
}

function KeyStatus({ ok, name, optional }: { ok: boolean; name: string; optional?: boolean }) {
  return (
    <span className="flex flex-col gap-0.5">
      <AdminStatus tone={ok ? "success" : optional ? "neutral" : "warning"} label={ok ? "Set" : optional ? "Not set (speed findings skipped)" : "Not set (nothing runs)"} />
      <span className="font-mono text-xs text-muted-foreground">{name}</span>
    </span>
  );
}

function PictureLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
      {label}
    </a>
  );
}
