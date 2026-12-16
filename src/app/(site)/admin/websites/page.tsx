import { AlertTriangle, CalendarClock, Globe, Search } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listWebsites, type AdminWebsite } from "@/lib/admin/actions";
import { getBadgeNotice } from "@/lib/admin/badges";
import { dismissedFailures, FAILED_ANALYSIS_WHAT, openFailedAnalyses } from "@/lib/admin/failed-analysis";
import { DATE_RANGES, pageFrom } from "@/lib/admin/shared";
import { websiteArticleFacts, type WebsiteArticleFacts } from "@/lib/admin/article-facts";
import { articleStateLines, deletedLine } from "@/lib/admin/article-state";
import { firstArticleStatus, type FirstArticleStatus } from "@/lib/articles/first-article-status";
import { cmsBadge } from "@/lib/admin/website-cms";
import { readFirstArticleSettings } from "@/lib/onboarding/first-article-settings";
import { listDailyLimits } from "@/lib/publishing/daily-cap";
import { listIndexOverrides } from "@/lib/indexing/free-override";
import { freePlanWebsiteIds } from "@/lib/plans/free-plan-server";

import { BadgeNotice } from "../_ui/badge-notice";
import { DismissFailedAnalyses } from "../_ui/dismiss-failed-analyses";
import { ExpandableText } from "../_ui/expandable-text";
import { AdminPage, AdminPageHeader } from "../_ui/page";
import { AdminStatus, type StatusTone } from "../_ui/status";
import { AdminEmpty } from "../_ui/states";
import { AdminTableCard } from "../_ui/table";
import { AdminToolbar } from "../_ui/toolbar";
import { BulkCheckbox, BulkDeleteBar, BulkRow, BulkSelectAll, BulkSelectionProvider } from "../bulk-delete";
import {
  DateCell,
  n,
  PastEndNotice,
  plural,
  RelatedLink,
  SubscriptionStatus,
} from "../organizations/list-parts";
import { pageHref, Pagination } from "../pagination";
import { FailedAnalyses } from "./failed-analyses";
import { FirstArticleSettings } from "./first-article-settings";
import { RetryFirstPlanButton } from "./retry-first-plan-button";
import { StartFreeButton } from "./start-free-button";
import { WebsiteActions } from "./website-actions";

/**
 * Every website on the platform.
 *
 * WHY THIS PAGE EXISTS: a website could previously only be removed by
 * deleting the workspace that owned it - which also took the customer's
 * account, their other sites, their colleagues and their payment history. An
 * operator asked to remove one wrong domain had no proportionate way to do
 * it, and the Organizations page listed a website count without a way to look
 * at what it counted.
 */

export const dynamic = "force-dynamic";
export const metadata = { title: "Websites" };

const BASE = "/admin/websites";

/** Failed analyses listed with Retry and Dismiss above the table; the rest are under Status: Failed. */
const FAILED_SHOWN = 10;

/** How long a website without an article says why under its name. */
const NO_ARTICLE_DAYS = 30;

/**
 * The values websites.status actually takes, in operator words. The filter
 * and the badge use the same label, so "Status: Failed" lists rows that say
 * Failed (the customer-facing wording - "Needs attention" - is for customers).
 */
const WEBSITE_STATUS: Record<string, { tone: StatusTone; label: string; title: string }> = {
  pending: { tone: "pending", label: "Pending", title: "Waiting to start the site analysis" },
  crawling: { tone: "info", label: "Crawling", title: "Reading the site" },
  researching: { tone: "info", label: "Researching", title: "Finding keyword opportunities" },
  ready: { tone: "success", label: "Ready", title: "Analysis finished" },
  failed: { tone: "danger", label: "Failed", title: "The site analysis did not finish" },
};

function WebsiteStatus({ status }: { status: string }) {
  const known = WEBSITE_STATUS[status];
  return <AdminStatus tone={known?.tone ?? "neutral"} label={known?.label ?? status} title={known?.title} />;
}

/** Under the count: how fast the first article was ready, and where the articles are (lib/admin/article-state.ts). */
function ArticleState({ row, facts }: { row: AdminWebsite; facts: WebsiteArticleFacts | undefined }) {
  const lines = facts ? articleStateLines({ ...facts, firstReadyAt: row.firstReadyAt, createdAt: row.createdAt, cms: row.cms }) : [];
  if (lines.length === 0) return null;
  return (
    <div className="mt-0.5 ml-auto max-w-56 space-y-0.5 text-xs whitespace-normal text-muted-foreground">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

function CmsStatus({ cms, pluginSeenAt }: { cms: string; pluginSeenAt: string | null }) {
  const badge = cmsBadge(cms, pluginSeenAt);
  return <AdminStatus tone={badge.tone} label={badge.label} title={badge.title} />;
}

/**
 * One row per website. The query joins the workspace's subscriptions, so a
 * workspace billed for several websites repeats each of its websites once per
 * subscription; shown once here, with an active subscription preferred (the
 * same choice the Organizations list makes).
 */
function oncePerWebsite(rows: AdminWebsite[]): AdminWebsite[] {
  const byId = new Map<string, AdminWebsite>();
  for (const row of rows) {
    const seen = byId.get(row.id);
    if (!seen) byId.set(row.id, row);
    else if (seen.subscriptionStatus !== "active" && row.subscriptionStatus === "active") byId.set(row.id, row);
  }
  return [...byId.values()];
}

/**
 * Why a recent website has no written article yet (lib/articles/first-article-status.ts),
 * so nobody has to guess. A reason that cannot be read is left out.
 */
async function noArticleReasons(rows: AdminWebsite[]): Promise<Map<string, Pick<FirstArticleStatus, "message" | "code" | "action">>> {
  const recent = Date.now() - NO_ARTICLE_DAYS * 24 * 60 * 60 * 1000;
  const waiting = rows.filter((row) => row.articlesWritten === 0 && row.createdAt.getTime() >= recent);
  const reasons = await Promise.all(waiting.map((row) => firstArticleStatus(row.id).catch(() => null)));
  return new Map(waiting.flatMap((row, i) => (reasons[i] ? [[row.id, { message: reasons[i].message, code: reasons[i].code, action: reasons[i].action }] as const] : [])));
}

export default async function AdminWebsitesPage({
  searchParams,
}: PageProps<"/admin/websites">) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "all";
  const added = typeof params.added === "string" ? params.added : "all";
  const cms = params.cms === "connected" || params.cms === "not_connected" ? params.cms : "all";
  const filtering = Boolean(search || status !== "all" || added !== "all" || cms !== "all");

  const page = pageFrom(params.page);
  const result = await listWebsites(search, page, {
    status,
    added,
    cms,
  });
  const { total, pageSize } = result;
  const rows = oncePerWebsite(result.rows);
  // Articles per day (lib/publishing/daily-cap.ts): every limit in force, shown above the table and in each row's menu.
  const limits = await listDailyLimits();
  const perDayOf = new Map(limits.map((limit) => [limit.websiteId, limit.perDay]));
  // "Index with SpeedyIndex" (lib/indexing/free-override.ts): Free websites an administrator chose to index.
  const indexed = await listIndexOverrides();
  const indexedIds = new Set(indexed.map((site) => site.websiteId));
  const whyOf = await noArticleReasons(rows);
  // Where each website's articles stand, and what the team deleted. Unreadable: the counts stay, without their states.
  const factsOf = await websiteArticleFacts(rows.map((row) => row.id)).catch((error) => {
    console.error("[admin/websites] article states could not be read", error);
    return new Map<string, WebsiteArticleFacts>();
  });
  // Free websites in this page: their menu offers "Write anyway (today)" (lib/admin/write-anyway.ts).
  const freeIds = await freePlanWebsiteIds(rows.map((row) => row.id)).catch(() => new Set<string>());
  // What the sidebar's number counts (owner, 2026-11-27): read with the cookie as it was before this visit cleared "new".
  const notice = await getBadgeNotice(BASE).catch(() => []);
  const firstArticle = await readFirstArticleSettings();
  // Failed analyses still counted, to retry or dismiss (client, 2026-12-04), and which listed rows were dismissed.
  const failed = await openFailedAnalyses(FAILED_SHOWN + 1).catch(() => []);
  const dismissed = await dismissedFailures(rows.filter((row) => row.status === "failed").map((row) => row.id)).catch(() => new Set<string>());

  const listParams = {
    q: search || undefined,
    status: status !== "all" ? status : undefined,
    added: added !== "all" ? added : undefined,
    cms: cms !== "all" ? cms : undefined,
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Websites"
        description="Every website across all workspaces, with its analysis status and the workspace that owns it. Newest first."
      />

      <BadgeNotice
        page="Websites"
        items={notice}
        note="Failed analyses count until they are analysed again, dismissed or deleted; new websites count until you open this page again."
        actions={{ [FAILED_ANALYSIS_WHAT]: (count) => <DismissFailedAnalyses count={count} /> }}
      />

      <FailedAnalyses
        sites={failed.slice(0, FAILED_SHOWN).map((site) => ({ id: site.id, domain: site.domain, failedAt: site.failedAt.toISOString() }))}
        more={failed.length > FAILED_SHOWN}
      />

      <AdminToolbar
        searchPlaceholder="Search domain or workspace"
        filters={[
          {
            param: "status",
            label: "Status",
            allValue: "all",
            options: [
              { value: "all", label: "Any" },
              ...Object.entries(WEBSITE_STATUS).map(([value, spec]) => ({ value, label: spec.label })),
            ],
          },
          {
            param: "added",
            label: "Added",
            allValue: "all",
            options: DATE_RANGES.map((range) => ({ ...range })),
          },
          {
            param: "cms",
            label: "CMS",
            allValue: "all",
            options: [
              { value: "all", label: "Any" },
              { value: "connected", label: "Connected" },
              { value: "not_connected", label: "Not connected" },
            ],
          },
        ]}
        resultLabel={plural(total, "website")}
      />

      {/*
        The websites the scheduler writes for at a daily limit, whatever page
        they are on: the one place to see them all. Each is changed from its
        row menu, "Articles per day…" (the domain link finds the row).
      */}
      <section aria-labelledby="daily-limits" className="rounded-xl border bg-card p-4 text-sm">
        <h2 id="daily-limits" className="flex items-center gap-2 font-semibold">
          <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
          Daily article limits
        </h2>
        {limits.length === 0 ? (
          <p className="mt-1 text-muted-foreground">
            No website has one: each is written at its monthly allowance&apos;s pace. Set one from a website&apos;s menu,
            &quot;Articles per day…&quot;.
          </p>
        ) : (
          <>
            <ul className="mt-2 flex flex-wrap gap-2">
              {limits.map((limit) => (
                <li key={limit.websiteId}>
                  <RelatedLink
                    href={`${BASE}?q=${encodeURIComponent(limit.domain)}`}
                    label={`${limit.domain}: ${limit.perDay} a day - show its row`}
                    className="inline-flex rounded-md border px-2 py-1"
                  >
                    {limit.domain}: {limit.perDay} a day
                  </RelatedLink>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              The most articles written on their own per day, whatever the monthly allowance. Change or remove one from
              the website&apos;s menu, &quot;Articles per day…&quot;.
            </p>
          </>
        )}
      </section>

      {/*
        Free websites sent to Google through SpeedyIndex anyway (client,
        2026-12-08), switched from a website's menu, "Index with SpeedyIndex".
      */}
      <section aria-labelledby="speedyindex-free" className="rounded-xl border bg-card p-4 text-sm">
        <h2 id="speedyindex-free" className="flex items-center gap-2 font-semibold">
          <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          Index with SpeedyIndex
        </h2>
        {indexed.length === 0 ? (
          <p className="mt-1 text-muted-foreground">
            No website is switched on: live articles are sent to Google for websites with a paid plan only. Switch a Free
            website on from its menu, &quot;Index with SpeedyIndex&quot;.
          </p>
        ) : (
          <>
            <ul className="mt-2 flex flex-wrap gap-2">
              {indexed.map((site) => (
                <li key={site.websiteId}>
                  <RelatedLink
                    href={`${BASE}?q=${encodeURIComponent(site.domain)}`}
                    label={`${site.domain}: indexed whatever its plan${site.updatedBy ? `, switched on by ${site.updatedBy}` : ""} - show its row`}
                    className="inline-flex rounded-md border px-2 py-1"
                  >
                    {site.domain}
                  </RelatedLink>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Their live articles are sent to Google like a paying website&apos;s, within the daily SpeedyIndex limit
              (about $0.10 per indexed article). Switch one off from its menu.
            </p>
          </>
        )}
      </section>

      {/* "First article in minutes" (2026-12-02): automatic Free start and release (lib/onboarding/first-article-settings.ts). */}
      <FirstArticleSettings state={firstArticle} />

      <BulkSelectionProvider items={rows.map((row) => ({ id: row.id, label: row.domain }))}>
        <AdminTableCard
          toolbar={<BulkDeleteBar kind="websites" />}
          footer={
            rows.length > 0 ? (
              <Pagination page={page} pageSize={pageSize} total={total} params={listParams} basePath={BASE} />
            ) : null
          }
        >
          {rows.length === 0 ? (
            total > 0 ? (
              <PastEndNotice page={page} firstPageHref={pageHref(BASE, listParams, 1)} />
            ) : (
              <AdminEmpty
                filtering={filtering}
                icon={Globe}
                noun="websites"
                title="No websites yet"
                description="Websites appear here as soon as a customer adds one."
                clearHref={BASE}
              />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <BulkSelectAll label="Select every website on this page" />
                  </TableHead>
                  <TableHead>Website</TableHead>
                  <TableHead className="hidden md:table-cell">Workspace</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>CMS</TableHead>
                  <TableHead data-numeric className="hidden sm:table-cell">
                    Articles
                  </TableHead>
                  <TableHead className="hidden xl:table-cell">Workspace subscription</TableHead>
                  <TableHead className="hidden sm:table-cell">Added</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const bareDomain = row.domain.toLowerCase().replace(/^www\./, "");
                  const facts = factsOf.get(row.id);
                  const deleted = deletedLine({ ...row, deletedByTeam: facts?.deletedByTeam });
                  return (
                    <BulkRow key={row.id} id={row.id}>
                      <TableCell>
                        <BulkCheckbox id={row.id} label={row.domain} />
                      </TableCell>
                      <TableCell>
                        <div className="max-w-80 min-w-0">
                          <ExpandableText text={row.domain} threshold={40} className="font-medium" />
                          {row.organizationName ? (
                            <p className="[overflow-wrap:anywhere] text-xs text-muted-foreground md:hidden">{row.organizationName}</p>
                          ) : null}
                          {indexedIds.has(row.id) ? <p className="mt-0.5 text-xs text-muted-foreground">Indexed with SpeedyIndex (admin switch)</p> : null}
                          {whyOf.get(row.id) ? <p className="mt-0.5 whitespace-normal text-xs text-muted-foreground">{row.articlesDeleted > 0 ? "No article now" : "No article yet"}: {whyOf.get(row.id)!.message}</p> : null}
                          {/* Owner's email not confirmed: start Free for them (owner + Daniel, 2026-12-10). */}
                          {whyOf.get(row.id)?.code === "email_unconfirmed" ? <StartFreeButton websiteId={row.id} domain={row.domain} /> : null}
                          {/* Its first content plan gave up, or was never made: one more research run. */}
                          {whyOf.get(row.id)?.action === "retry_plan" ? <RetryFirstPlanButton websiteId={row.id} domain={row.domain} /> : null}
                          {row.sameDomainElsewhere > 0 ? (
                            /* One WordPress site can publish for only one of them; the link lists them all. */
                            <p className="mt-0.5 flex items-start gap-1 whitespace-normal text-xs text-warning">
                              <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                              <RelatedLink
                                href={`${BASE}?q=${encodeURIComponent(bareDomain)}`}
                                label={`Same domain in ${plural(row.sameDomainElsewhere, "other website")} - WordPress publishes for one only. Show them.`}
                              >
                                Same domain in {plural(row.sameDomainElsewhere, "other website")} - WordPress
                                publishes for one only
                              </RelatedLink>
                            </p>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {row.organizationName ? (
                          <RelatedLink
                            href={`/admin/organizations?q=${encodeURIComponent(row.organizationName)}`}
                            label={`${row.organizationName} - open in Organizations`}
                            className="block max-w-56 [overflow-wrap:anywhere]"
                          >
                            {row.organizationName}
                          </RelatedLink>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <WebsiteStatus status={row.status} />
                        {dismissed.has(row.id) ? <p className="mt-0.5 text-xs text-muted-foreground">Dismissed - not counted</p> : null}
                      </TableCell>
                      <TableCell>
                        {/* Whether articles can reach the site (lib/admin/website-cms.ts). */}
                        <CmsStatus cms={row.cms} pluginSeenAt={row.pluginSeenAt} />
                      </TableCell>
                      <TableCell data-numeric className="hidden sm:table-cell">
                        {/* Articles has no website filter: the workspace filter plus the domain as the search. */}
                        {row.articleCount > 0 ? (
                          <RelatedLink
                            href={`/admin/articles?org=${encodeURIComponent(row.organizationId)}&q=${encodeURIComponent(row.domain)}`}
                            label={`${plural(row.articleCount, "article")} for ${row.domain}`}
                          >
                            {n(row.articleCount)}
                          </RelatedLink>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                        {row.articleCount > 0 ? <ArticleState row={row} facts={facts} /> : null}
                        {/* A deleted article is in no count above, but it was written. */}
                        {deleted ? <p className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground">{deleted}</p> : null}
                        {row.articleCount === 0 && !deleted ? <p className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground">Never written</p> : null}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">
                        {/*
                          The WORKSPACE's subscription, not the site's. Shown
                          because it is what decides whether deleting this site
                          leaves someone paying for nothing - the dialog says so
                          too.
                        */}
                        <SubscriptionStatus status={row.subscriptionStatus} />
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        <DateCell value={row.createdAt} />
                      </TableCell>
                      <TableCell className="text-right">
                        <WebsiteActions
                          websiteId={row.id}
                          domain={row.domain}
                          url={row.url}
                          articleCount={row.articleCount}
                          organizationId={row.organizationId}
                          organizationName={row.organizationName}
                          perDay={perDayOf.get(row.id) ?? null}
                          speedyIndex={indexedIds.has(row.id)}
                          status={row.status}
                          dismissed={dismissed.has(row.id)}
                          free={freeIds.has(row.id)}
                        />
                      </TableCell>
                    </BulkRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </AdminTableCard>
      </BulkSelectionProvider>
    </AdminPage>
  );
}
