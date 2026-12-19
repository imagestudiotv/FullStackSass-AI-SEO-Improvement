"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Eye, Loader2, Trash2 } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import type { ArticleRow } from "@/lib/articles/actions";
import {
  ARTICLE_FILTERS,
  articleFilterCount,
  matchesArticleFilter,
  sortByQueue,
  type ArticleFilter,
} from "@/lib/articles/publishing-filters";
import type { QueueCounts, QueueState } from "@/lib/articles/publishing-queue-state";
import type { Messages } from "@/lib/i18n/messages";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { format } from "@/lib/i18n/format";
import { paginate } from "@/lib/pagination";
import { PublishedLink } from "@/components/articles/published-link";
import { PublishNowButton } from "@/components/articles/publish-now-button";
import { QueueBadge } from "@/components/articles/queue-badge";
import { QueueFilterBar } from "@/components/articles/queue-filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePager } from "@/components/table-pager";

const PAGE_SIZES = [25, 50, 100] as const;

/** "Translation (IT)": the article in another of the website's languages (lib/articles/translations.ts). */
function TranslationLabel({ article, t }: { article: ArticleRow; t: Messages["app"]["research"] }) {
  if (!article.languageCode) return null;
  return (
    <span className="inline-block whitespace-nowrap rounded-md border px-1.5 py-0.5 align-middle text-xs text-muted-foreground">
      {format(t.translationOf, { language: article.languageCode.toUpperCase() })}
    </span>
  );
}

/**
 * The Articles tab (client design, 2026-12-04, repget-publishing-experience-v2.html:
 * queue()). Every written article in the publishing centre's states, with
 * the filter chips ("Ready", "Ready to publish", ...) and, on what the
 * customer can act on, the action itself: Publish now, Review & publish,
 * Review issue. The filter is the page's, so the banner above can open this
 * tab on "Ready".
 */
export function ArticleList({ websiteId, articles, byArticle, counts, filter, onFilter, pending, busyId, onDelete, t, tStatus, pc }: {
  websiteId: string;
  articles: ArticleRow[];
  /** Each article's publishing state (lib/articles/publishing-queue.ts); translations have none. */
  byArticle: Record<string, QueueState>;
  counts: QueueCounts;
  filter: ArticleFilter;
  onFilter: (filter: ArticleFilter) => void;
  pending: boolean;
  busyId: string | null;
  onDelete: (id: string) => void;
  t: Messages["app"]["research"];
  tStatus: Messages["app"]["status"];
  pc: PublishingCenterCopy;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  // A filter chosen from outside (the banner) starts on the first page too.
  const [pageFilter, setPageFilter] = useState(filter);
  if (pageFilter !== filter) {
    setPageFilter(filter);
    setPage(1);
  }
  const matching = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const found = articles.filter(article => matchesArticleFilter(byArticle[article.id], filter) &&
      (!term || `${article.title} ${article.targetKeyword ?? ""}`.toLocaleLowerCase().includes(term)));
    // Every article as listed; a narrowed list puts what can be published first.
    return filter === "all" ? found : sortByQueue(found, article => byArticle[article.id]);
  }, [articles, byArticle, query, filter]);
  const paging = paginate(matching.length, page, pageSize);
  const visible = matching.slice(paging.start, paging.end);
  const changePage = (next: number) => {
    setPage(next);
    root.current?.scrollIntoView({ block: "start" });
  };
  const filterLabel = (value: ArticleFilter) =>
    value === "ready" ? pc.filterReady : value === "all" ? pc.filterAllArticles : pc.state[value];
  const filterOptions = ARTICLE_FILTERS.map(value => ({
    value,
    label: filterLabel(value),
    count: articleFilterCount(value, counts, articles.length),
  }));

  const removeButton = (article: ArticleRow) => (
    <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0"
      aria-label={format(t.deleteArticleLabel, { title: article.title })}
      disabled={pending} onClick={() => onDelete(article.id)}>
      {pending && busyId === article.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
    </Button>
  );
  const badge = (article: ArticleRow) => {
    const state = byArticle[article.id];
    return state ? <QueueBadge state={state} label={pc.state[state]} /> : <StatusBadge status={article.status} t={tStatus} />;
  };
  /** Published: where, beside the badge (client, 19 Dec 2026). */
  const livePost = (article: ArticleRow) =>
    (byArticle[article.id] ?? article.status) === "published" ? <PublishedLink url={article.liveUrl} copy={pc} /> : null;
  const help = (article: ArticleRow) => {
    const state = byArticle[article.id];
    return state ? <p className="text-xs text-muted-foreground">{pc.stateHelp[state]}</p> : null;
  };
  /** The design's queueActions(): the main action last, Preview before it. */
  const actions = (article: ArticleRow) => {
    const state = byArticle[article.id];
    const href = `/websites/${websiteId}/articles/${article.id}`;
    const preview = (
      <Button asChild variant="outline" size="sm" className="h-8">
        <Link href={href}><Eye className="size-4" aria-hidden="true" />{pc.preview}</Link>
      </Button>
    );
    if (state === "approved") {
      return <>{preview}<PublishNowButton websiteId={websiteId} articleId={article.id} title={article.title} copy={pc} className="h-8" /></>;
    }
    if (state === "review") {
      return (
        <>
          {preview}
          <Button asChild size="sm" className="h-8">
            <Link href={href}><ArrowRight className="size-4" aria-hidden="true" />{pc.reviewPublish}</Link>
          </Button>
        </>
      );
    }
    if (state === "warning") {
      return (
        <Button asChild variant="outline" size="sm"
          className="h-8 border-orange-200 bg-orange-50 text-primary hover:bg-orange-100 hover:text-primary dark:border-primary/30 dark:bg-primary/10">
          <Link href={href}><AlertTriangle className="size-4" aria-hidden="true" />{pc.reviewIssue}</Link>
        </Button>
      );
    }
    if (state === "published") return preview;
    return null;
  };

  return (
    <div ref={root} className="scroll-mt-20 space-y-4">
      <QueueFilterBar options={filterOptions} value={filter} onChange={onFilter} label={pc.filterLabel} />
      <div className="space-y-1.5 sm:max-w-sm">
        <label htmlFor={`${id}-search`} className="text-sm font-medium">{t.searchArticles}</label>
        <Input id={`${id}-search`} className="h-11" type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
      </div>
      {matching.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">{t.noArticleMatch}</p>
          <Button variant="link" onClick={() => { setQuery(""); onFilter("all"); setPage(1); }}>{t.clearFilters}</Button>
        </div>
      ) : (
        <>
          <ul className="divide-y rounded-lg border lg:hidden">
            {visible.map(article => (
              <li key={article.id} data-article={article.id} className="flex items-start gap-2 p-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {badge(article)}
                    {livePost(article)}
                    <TranslationLabel article={article} t={t} />
                  </div>
                  <div className="space-y-0.5">
                    <Link className="block break-words text-sm font-medium hover:underline" href={`/websites/${websiteId}/articles/${article.id}`}>{article.title}</Link>
                    {help(article)}
                  </div>
                  {actions(article) ? <div className="flex flex-wrap items-center gap-1.5 [&>*:last-child]:flex-1 sm:[&>*:last-child]:flex-none">{actions(article)}</div> : null}
                </div>
                {removeButton(article)}
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table className="table-fixed">
              <TableHeader><TableRow>
                <TableHead>{t.title}</TableHead><TableHead className="w-40">{t.status}</TableHead>
                <TableHead className="w-20">{t.words}</TableHead>
                <TableHead className="w-60"><span className="sr-only">{pc.publishNow}</span></TableHead>
                <TableHead className="w-14"><span className="sr-only">{t.deleteArticleLabel.replace("{title}", "")}</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>{visible.map(article => (
                <TableRow key={article.id} data-article={article.id}>
                  <TableCell className="whitespace-normal break-words">
                    <Link className="font-medium hover:underline" href={`/websites/${websiteId}/articles/${article.id}`}>{article.title}</Link> <TranslationLabel article={article} t={t} />
                    {help(article)}
                  </TableCell>
                  <TableCell className="whitespace-normal"><div className="flex flex-col items-start gap-1">{badge(article)}{livePost(article)}</div></TableCell>
                  <TableCell className="text-muted-foreground">{article.wordCount?.toLocaleString() ?? "-"}</TableCell>
                  <TableCell><div className="flex flex-wrap items-center justify-end gap-1.5">{actions(article)}</div></TableCell>
                  <TableCell>{removeButton(article)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        </>
      )}
      <TablePager page={paging.current} pageCount={paging.pageCount} first={matching.length ? paging.start + 1 : 0}
        last={paging.end} total={matching.length} pageSize={pageSize} pageSizes={PAGE_SIZES}
        onPage={changePage} onPageSize={size => { setPageSize(size); setPage(1); }}
        labels={{ ...t, pagination: t.articlePages }} />
    </div>
  );
}
