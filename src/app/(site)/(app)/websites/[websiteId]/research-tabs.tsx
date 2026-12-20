"use client";

import {
  CalendarDays,
  FileText,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { format } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ArticleList } from "@/components/articles/article-list";
import { ContentCalendar } from "./content-calendar";
import { PlannedArticles, type FreeFlowView } from "./content/planned-articles";
import type { Dec12S2Copy } from "@/lib/i18n/dec12-s2";
import type { Dec16FreeFlowCopy } from "@/lib/i18n/dec16-free-flow";
import { PlanBanner } from "./plan-banner";
import type { ArticleFilter, ResearchTab } from "@/lib/articles/publishing-filters";
import { readyCount, type QueueCounts, type QueueState } from "@/lib/articles/publishing-queue-state";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { useRefreshWhile } from "@/components/refresh-while";
import { TablePager } from "@/components/table-pager";
import { paginate } from "@/lib/pagination";
import { runOutcome } from "@/lib/keywords/research-state";
import { knownDifficulty } from "@/lib/keywords/score";
import { intentLabel } from "@/lib/keywords/labels";
import { StarterNotice, starterUpgradeHref } from "@/components/starter-plan/starter-notice";
import { STARTER_COPY } from "@/lib/i18n/starter-plan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  addKeywords,
  deleteKeyword,
  startResearch,
  type CalendarRow,
  type KeywordRow,
} from "@/lib/keywords/actions";
import {
  deleteArticle,
  type ArticleRow,
} from "@/lib/articles/actions";

type ResearchTabsProps = {
  websiteId: string;
  /**
   * The publishing centre (lib/articles/publishing-queue.ts): every article's
   * state and the counts, for the banner, the calendar and the Articles tab.
   */
  queue: { counts: QueueCounts; byArticle: Record<string, QueueState> };
  /** The publishing centre's words, in the reader's language. */
  pc: PublishingCenterCopy;
  /** The tab to open on (?tab=articles from the dashboard); the content plan otherwise. */
  initialTab?: ResearchTab;
  /** The Articles filter to open on (?filter=ready); every article otherwise. */
  initialFilter?: ArticleFilter;
  keywords: KeywordRow[];
  calendar: CalendarRow[];
  articles: ArticleRow[];
  /** True while a research run is in flight, so the UI can say so. */
  researching: boolean;
  /**
   * This month's articles are all used, so a re-plan adds nothing until the
   * plan renews - said as that, not as a plan that failed to rebuild.
   */
  monthUsedUp: boolean;
  /** The add field's example, from the website's own services (lib/keywords/placeholder.ts), or null. */
  keywordExamples?: string | null;
  /** This screen's copy, already in the reader's language. */
  t: Messages["app"]["research"];
  /** Shared words used on several screens. */
  tCommon: Messages["app"]["common"];
  /** The status vocabulary, forwarded to the calendar and the badges. */
  tStatus: Messages["app"]["status"];
  /** The calendar's own slice, forwarded to it. */
  tCalendar: Messages["app"]["calendar"];
  /** The reader's language, forwarded to the calendar for month and weekday names. */
  locale?: Locale;
  /** On Starter: no calendar view and no topics; the page sends no topic names either. */
  starter?: boolean;
  /**
   * The Planned Articles page of 12 Dec 2026 (content/planned-articles.tsx),
   * while the "Free 3-article flow" switch is on; the tabs below otherwise.
   * free: the Free website's slots and hold, null on a paid one.
   */
  v3?: { free: FreeFlowView | null; copy: Dec12S2Copy; last: Pick<Dec16FreeFlowCopy, "subTeamLast" | "heldLater">; research: boolean } | null;
};

/** Rows per page on the Opportunities table; the first is the default. */
const KEYWORD_PAGE_SIZES = [25, 50, 100] as const;

const INTENT_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  transactional: "default",
  commercial: "default",
  informational: "secondary",
  navigational: "outline",
};

/**
 * Competition in words, not a 0-100 score.
 *
 * "34" means nothing to a dentist. "Low" tells them whether it is worth
 * going after, which is the only decision they need to make.
 */
function difficultyLabel(
  value: number | null,
  t: Messages["app"]["research"],
): string {
  /*
    Unmeasured is a dash, not "Low": the provider answers 0 where it had no
    data, and a whole sparse market read "Low" (lib/keywords/score.ts).
  */
  const known = knownDifficulty(value);
  if (known === null) return "-";
  if (known < 30) return t.difficultyLow;
  if (known < 50) return t.difficultyMedium;
  if (known < 70) return t.difficultyHigh;
  return t.difficultyVeryHigh;
}

export function ResearchTabs({
  websiteId,
  queue,
  pc,
  initialTab = "calendar",
  initialFilter = "all",
  keywords,
  calendar,
  articles,
  researching,
  monthUsedUp,
  keywordExamples,
  t,
  tCalendar,
  tCommon,
  tStatus,
  locale,
  starter = false,
  v3 = null,
}: ResearchTabsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  /** The add-keywords field. */
  const [newKeywords, setNewKeywords] = useState("");
  /** The open tab and the Articles filter: the banner sets both at once. */
  const [tab, setTab] = useState<ResearchTab>(initialTab);
  const [articleFilter, setArticleFilter] = useState<ArticleFilter>(initialFilter);
  const waiting = readyCount(queue.counts);
  /** The banner's button: the Articles tab on "Ready", or on every article while nothing waits. */
  const bannerFilter: ArticleFilter = waiting > 0 ? "ready" : "all";

  function openQueue() {
    setTab("articles");
    setArticleFilter(bannerFilter);
  }

  /*
    The Opportunities table, a page at a time.

    It rendered every keyword at once - up to 300 on Grow and 1,200 on Scale -
    as one list the customer could only scroll. Paged in the browser: every
    keyword is already here, so a page is a slice, and adding or removing one
    works exactly as before. The search narrows the list first, by keyword or
    by topic, and paging runs over what it leaves.
  */
  const [keywordQuery, setKeywordQuery] = useState("");
  const [keywordPage, setKeywordPage] = useState(1);
  const [keywordPageSize, setKeywordPageSize] = useState<number>(KEYWORD_PAGE_SIZES[0]);
  const keywordTable = React.useRef<HTMLDivElement>(null);

  const matchingKeywords = React.useMemo(() => {
    const query = keywordQuery.trim().toLowerCase();
    if (!query) return keywords;
    return keywords.filter(
      (keyword) =>
        keyword.term.toLowerCase().includes(query) ||
        (keyword.clusterName?.toLowerCase().includes(query) ?? false),
    );
  }, [keywords, keywordQuery]);
  // Clamped: deleting the last row of the last page lands on the page before.
  const keywordSlice = paginate(matchingKeywords.length, keywordPage, keywordPageSize);
  const visibleKeywords = matchingKeywords.slice(keywordSlice.start, keywordSlice.end);

  /**
   * To another page, bringing the table's top into view when the controls
   * that were pressed sit below a long page: otherwise the new page opens
   * on its last rows.
   */
  function showKeywordPage(page: number) {
    setKeywordPage(page);
    // 64: below the app's sticky 56px header, which would otherwise cover it.
    if ((keywordTable.current?.getBoundingClientRect().top ?? 0) < 64) {
      keywordTable.current?.scrollIntoView({ block: "start" });
    }
  }

  /** A new page size keeps the first row being read on screen. */
  function changeKeywordPageSize(size: number) {
    setKeywordPageSize(size);
    setKeywordPage(Math.floor(keywordSlice.start / size) + 1);
  }

  function searchKeywords(query: string) {
    setKeywordQuery(query);
    setKeywordPage(1);
  }

  /*
    Follow a research run to its end.

    `researching` comes from the server render, and nothing re-rendered this
    screen until the customer reloaded - so a run that failed four minutes in
    left "Looking…" spinning for as long as they cared to watch. Refreshing
    every few seconds while it runs lets the screen change the moment the job
    does, and stops as soon as it has.
  */
  // Every 3s, one timer shared with the layout's ResearchWatcher (components/refresh-while.ts).
  useRefreshWhile(researching);

  /*
    How the run ended, said here rather than left to the notification bell.

    By whether the PLAN CHANGED, not by whether one exists: a successful run
    replaces every still-planned item (save-calendar deletes and re-inserts
    them), so new planned ids mean a new plan. A failed re-run leaves the old
    plan in place - counting rows said "Your content plan is ready" while the
    bell said research had failed.
  */
  const plannedIds = React.useMemo(
    () => new Set(calendar.filter((item) => item.status === "planned").map((item) => item.id)),
    [calendar],
  );
  /** The planned ids when this run started: at the press, or when the page first saw it running. */
  const beforeRun = React.useRef<Set<string> | null>(researching ? plannedIds : null);
  const wasResearching = React.useRef(researching);
  React.useEffect(() => {
    if (researching && !wasResearching.current && !beforeRun.current) beforeRun.current = plannedIds;
    if (wasResearching.current && !researching) {
      const outcome = runOutcome(beforeRun.current ?? new Set<string>(), plannedIds, calendar.length);
      if (outcome === "ready") toast.success(t.planReady);
      // Nothing new could be planned, and that is why: not a failure.
      else if (monthUsedUp) toast.info(t.monthUsedUp, { duration: 15000 });
      else toast.error(outcome === "failed" ? t.researchFailed : t.planNotRebuilt, { duration: 15000 });
      beforeRun.current = null;
    }
    wasResearching.current = researching;
  }, [researching, plannedIds, calendar.length, monthUsedUp, t.researchFailed, t.planReady, t.planNotRebuilt, t.monthUsedUp]);

  function handleResearch() {
    // The plan as it stands now, so the end of this run can tell a new plan from the old one.
    beforeRun.current = plannedIds;
    startTransition(async () => {
      const result = await startResearch(websiteId);
      if (!result.ok) {
        beforeRun.current = null;
        toast.error(result.error);
        return;
      }
      toast.success(t.researching);
      router.refresh();
    });
  }

  /**
   * Adds the keywords somebody typed.
   *
   * The field is cleared only on success: a failed submission that also wipes
   * what was typed makes the customer retype a list they may have pasted from
   * somewhere else.
   */
  function handleAddKeywords(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newKeywords.trim()) return;

    startTransition(async () => {
      const result = await addKeywords(websiteId, newKeywords);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setNewKeywords("");
      /*
        Back to the top of the unfiltered list, where the new terms land:
        they have no score yet, and the list puts unscored terms first.
        A search left in place could hide them entirely.
      */
      searchKeywords("");
      /*
        Says what happened to every term AND what the product is now doing.
        "8 added" on a list of ten reads as a bug unless the other two are
        accounted for, and a content plan that silently starts rebuilding is
        the kind of surprise that makes people press the button again.
      */
      const { added, skipped, replanned, planBusy, monthUsedUp: usedUp } = result.data;
      // In the reader's language, naming the button by its own label.
      const counted =
        skipped > 0
          ? format(t.keywordsAddedSkipped, { added, skipped })
          : format(t.keywordsAdded, { added });

      if (replanned) beforeRun.current = plannedIds;
      toast.success(
        replanned
          ? `${counted} ${t.replanning}`
          : planBusy
            ? `${counted} ${format(t.planBusy, { button: t.refresh })}`
            : usedUp
              ? `${counted} ${t.monthUsedUp}`
              : counted,
        usedUp ? { duration: 15000 } : undefined,
      );
      router.refresh();
    });
  }

  function handleDeleteKeyword(id: string, term: string) {
    setBusyId(id);
    startTransition(async () => {
      const result = await deleteKeyword(websiteId, id);
      setBusyId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Removed "${term}"`);
      router.refresh();
    });
  }


  function handleDeleteArticle(id: string) {
    setBusyId(id);
    startTransition(async () => {
      const result = await deleteArticle(websiteId, id);
      setBusyId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(t.articleDeleted);
      router.refresh();
    });
  }





  /* The panels, shared by the tabs below and by the Planned Articles page (planned-articles.tsx). */
  const planEmptyCard = (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="size-4" aria-hidden="true" />
                {tCommon.noPlanYet}
              </CardTitle>
              <CardDescription>
                {researching
                  ? t.researching
                  : keywords.length > 0
                    ? tCommon.noPlanYetHaveKeywords
                    : tCommon.researchIntro}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={handleResearch} disabled={pending || researching}>
                {researching ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {t.looking}
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" />
                    {tCommon.buildPlan}
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
  );
  /* Every article of the website with its filter and actions: the Articles tab, and List view on the 12 Dec page. */
  const articlesBody = (
          <>
            {articles.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                {t.nothingWritten} <strong>{t.write}</strong>
              </p>
            ) : (
              <ArticleList websiteId={websiteId} articles={articles} byArticle={queue.byArticle} counts={queue.counts}
                filter={articleFilter} onFilter={setArticleFilter} pending={pending} busyId={busyId}
                onDelete={handleDeleteArticle} t={t} tStatus={tStatus} pc={pc} />
            )}
          </>
  );
  const articlesCard = (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.articles}</CardTitle>
            <CardDescription>{t.articlesHelp}</CardDescription>
          </CardHeader>
          <CardContent>{articlesBody}</CardContent>
        </Card>
  );
  /* Research's keywords, added to and removed from the plan: the Opportunities tab, and List view on the 12 Dec page. */
  const keywordsBody = (
          <>
            {/*
              Add your own terms.

              Research is good at the obvious phrases and blind to the ones a
              business knows from its own customers — and what it finds caps
              everything downstream, because the topics are built from the
              keywords and the content plan is built from the topics. A niche
              business whose research returned thirty terms got a plan far
              smaller than the one they pay for, with no way to say so.

              Above the table rather than below it: on a long list the control
              would otherwise be off-screen at the moment someone reads a term
              and thinks of one we missed.
            */}
            <form onSubmit={handleAddKeywords} className="mb-4 flex gap-2">
              <Input
                value={newKeywords}
                onChange={(event) => setNewKeywords(event.target.value)}
                placeholder={keywordExamples ? format(t.addKeywordsExample, { examples: keywordExamples }) : t.addKeywordsPlaceholder}
                aria-label={t.addKeywordsLabel}
                disabled={pending}
              />
              <Button
                type="submit"
                variant="outline"
                disabled={pending || !newKeywords.trim()}
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {t.addKeywordsButton}
              </Button>
            </form>
            <p className="mb-4 text-xs text-muted-foreground">
              {t.addKeywordsHelp}
            </p>

            {starter ? <StarterNotice locale={locale ?? "en"} reason="clustering" websiteId={websiteId} className="mb-4" /> : null}

            <div ref={keywordTable} className="scroll-mt-20">
            {/*
              Only once there is more than a page to look through - and kept
              while a search is typed, or deleting rows down to one page would
              hide the box with its filter still applied.
            */}
            {keywords.length > KEYWORD_PAGE_SIZES[0] || keywordQuery ? (
              <div className="relative mb-3 w-full sm:max-w-sm">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={keywordQuery}
                  onChange={(event) => searchKeywords(event.target.value)}
                  placeholder={t.searchKeywordsPlaceholder}
                  aria-label={t.searchKeywordsLabel}
                  enterKeyHint="search"
                  className="pl-8 pr-9"
                />
                {keywordQuery ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute right-1 top-1/2 -translate-y-1/2"
                    aria-label={t.clearSearch}
                    onClick={() => searchKeywords("")}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            ) : null}

            <Table minWidth="34rem">
              <TableHeader>
                <TableRow>
                  <TableHead>{t.keyword}</TableHead>
                  <TableHead className="w-24">{t.opportunity}</TableHead>
                  <TableHead className="w-28">{t.searchesPerMonth}</TableHead>
                  <TableHead className="hidden w-32 sm:table-cell">
                    {t.competition}
                  </TableHead>
                  {starter ? null : <TableHead className="hidden md:table-cell">{t.topic}</TableHead>}
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {matchingKeywords.length === 0 && keywordQuery.trim() ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="whitespace-normal py-6 text-center text-sm text-muted-foreground"
                    >
                      {format(t.noKeywordMatch, { query: keywordQuery.trim() })}{" "}
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto p-0"
                        onClick={() => searchKeywords("")}
                      >
                        {t.clearSearch}
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : null}
                {visibleKeywords.map((keyword) => (
                  <TableRow key={keyword.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span>{keyword.term}</span>
                        {keyword.intent ? (
                          <Badge
                            variant={
                              INTENT_VARIANT[keyword.intent] ?? "secondary"
                            }
                            className="hidden lg:inline-flex"
                          >
                            {intentLabel(keyword.intent, tCommon)}
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {keyword.priorityScore?.toFixed(1) ?? "-"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {keyword.volume?.toLocaleString() ?? "-"}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {difficultyLabel(keyword.difficulty, t)}
                    </TableCell>
                    {starter ? null : (
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {keyword.clusterName ?? "-"}
                      </TableCell>
                    )}
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${keyword.term}`}
                        disabled={pending && busyId === keyword.id}
                        onClick={() =>
                          handleDeleteKeyword(keyword.id, keyword.term)
                        }
                      >
                        {pending && busyId === keyword.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {matchingKeywords.length > KEYWORD_PAGE_SIZES[0] ? (
              <TablePager
                page={keywordSlice.current}
                pageCount={keywordSlice.pageCount}
                first={keywordSlice.start + 1}
                last={keywordSlice.end}
                total={matchingKeywords.length}
                pageSize={keywordPageSize}
                pageSizes={KEYWORD_PAGE_SIZES}
                onPage={showKeywordPage}
                onPageSize={changeKeywordPageSize}
                labels={{
                  pagination: t.keywordPages,
                  showingRange: t.showingRange,
                  perPage: t.perPage,
                  pageOf: t.pageOf,
                  firstPage: t.firstPage,
                  previousPage: t.previousPage,
                  nextPage: t.nextPage,
                  lastPage: t.lastPage,
                  goToPage: t.goToPage,
                }}
              />
            ) : null}
            </div>
          </>
  );
  const keywordsCard = (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.keywords}</CardTitle>
            <CardDescription>{t.keywordsHelp}</CardDescription>
          </CardHeader>
          <CardContent>{keywordsBody}</CardContent>
        </Card>
  );

  /*
    The Planned Articles page of 12 Dec 2026, behind the "Free 3-article flow"
    switch. Its tab row is the design's alone (Calendar | List view; Upcoming
    | Month on a phone): every article with its filter and actions, and the
    Opportunities with Refresh, are List view's sections after the queue.
    ?tab=articles / ?tab=keywords open List view on that section.
  */
  if (v3) {
    return (
      <PlannedArticles
        websiteId={websiteId}
        locale={locale ?? "en"}
        calendar={calendar}
        articles={articles}
        byArticle={queue.byArticle}
        free={v3.free}
        copy={v3.copy}
        last={v3.last}
        pc={pc}
        tCalendar={tCalendar}
        tCommon={tCommon}
        research={v3.research}
        initialView={initialTab === "calendar" && !starter ? "calendar" : "list"}
        calendarLocked={starter ? { label: STARTER_COPY[locale ?? "en"].calendarTab, href: starterUpgradeHref(websiteId) } : null}
        focus={initialTab === "calendar" ? null : initialTab}
        planEmpty={planEmptyCard}
        articlesSection={{ title: t.articles, help: t.articlesHelp, count: articles.length, waiting, body: articlesBody }}
        ideasSection={{ title: t.opportunities, help: t.keywordsHelp, count: keywords.length, body: keywordsBody }}
        refresh={{ label: researching ? t.looking : t.refresh, busy: researching, disabled: pending || researching, onClick: handleResearch }}
      />
    );
  }

  const empty = keywords.length === 0 && calendar.length === 0;

  if (empty) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4" />
            {tCommon.noOpportunities}
          </CardTitle>
          <CardDescription>
            {/* While it runs, say so - not "find opportunities" beside a spinning button. */}
            {researching ? t.researching : tCommon.researchIntro}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={handleResearch} disabled={pending || researching}>
            {researching ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {t.looking}
              </>
            ) : (
              <>
                <Search className="size-4" />
                {tCommon.findOpportunities}
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
    {/* What waits on the customer, under the research notice (client design, 2026-12-04). */}
    <PlanBanner
      counts={queue.counts}
      pc={pc}
      onReview={openQueue}
      showing={tab === "articles" && articleFilter === bannerFilter}
    />
    <Tabs value={tab} onValueChange={(value) => setTab(value as ResearchTab)}>
      {/*
        Wraps on a narrow screen. Three tabs and a button on one unwrapping
        row measured 515px against a 390px phone, so the whole page scrolled
        sideways — the tabs are the page's navigation and were the part pushed
        off the edge.
      */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/*
          The tab row scrolls within itself rather than forcing the page to.
          Three labels with counts do not fit a phone at any wrapping, and a
          list that wraps to three lines costs more room than it saves.
        */}
        <TabsList className="max-w-full flex-wrap justify-start gap-1 group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="calendar" className="min-h-11 flex-none">
            <CalendarDays className="size-4" />
            {t.contentPlan} ({calendar.length})
          </TabsTrigger>
          <TabsTrigger value="articles" className="min-h-11 flex-none">
            <FileText className="size-4" />
            {t.articlesTab} ({articles.length})
            {/* How many wait on the customer, as on the menu (client design, 2026-12-04). */}
            {waiting > 0 ? (
              <span className="min-w-[22px] rounded-full bg-orange-100 px-1.5 text-center text-[11px] font-bold text-primary tabular-nums dark:bg-primary/15">
                {waiting}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="keywords" className="min-h-11 flex-none">
            <Search className="size-4" />
            {t.opportunities} ({keywords.length})
          </TabsTrigger>
        </TabsList>
        <Button
          variant="outline"
          size="sm"
          onClick={handleResearch}
          disabled={pending || researching}
        >
          {researching ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}
          {researching ? t.looking : t.refresh}
        </Button>
      </div>

      <TabsContent value="calendar" className="mt-4">
        {/*
          A calendar with nothing in it needs to say so, and offer the way
          out.

          The full-page empty state above only appears when there are NO
          keywords AND no calendar. A run that stored keywords and then
          failed before planning - which is exactly what happened to the
          client when clustering ran out of room - lands here instead: a
          month grid reading "0 Planned", every day blank, and the only
          control a small outline "Refresh" beside the tabs. He described it
          precisely: "I'm on this step but users can't do nothing here. They
          are not having options, and they can't go ahead."

          So the state gets named and given the same button the empty state
          has, in the place the customer is already looking.
        */}
        {calendar.length === 0 ? (
          planEmptyCard
        ) : (
        <Card>
          <CardContent>
            <ContentCalendar
              websiteId={websiteId}
              calendar={calendar}
              articles={articles}
              byArticle={queue.byArticle}
              heading={{ title: t.plannedArticles, description: t.plannedHelp }}
              pc={pc}
              t={tCalendar}
              tCommon={tCommon}
              tStatus={tStatus}
              locale={locale}
            />
          </CardContent>
        </Card>
        )}
      </TabsContent>

      <TabsContent value="articles" className="mt-4">
        {articlesCard}
      </TabsContent>

      <TabsContent value="keywords" className="mt-4">
        {keywordsCard}
      </TabsContent>
    </Tabs>
    </>
  );
}
