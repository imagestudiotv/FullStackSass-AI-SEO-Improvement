import "server-only";

import { and, desc, eq, gte, inArray, or } from "drizzle-orm";

import { getPerformance } from "@/lib/analytics/actions";
import { listArticles } from "@/lib/articles/actions";
import { getTrafficChanges } from "@/lib/articles/refresh-actions";
import { getLatestAudit } from "@/lib/audit/actions";
import { getNetworkStatus, listRequests } from "@/lib/backlinks/actions";
import { creditOverview } from "@/lib/credits/overview";
import { getDashboardOverview } from "@/lib/dashboard/overview";
import { getNextActions } from "@/lib/dashboard/next-actions";
import { getTasks } from "@/lib/tasks/tasks";
import { articleTitleText } from "@/lib/i18n/article-delivery";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { db } from "@/lib/db";
import { socialSuggestions, videoIdeas } from "@/lib/db/schema";
import { getGeoOverview } from "@/lib/geo/actions";
import { aiVisibilityWords } from "@/lib/geo/engines";
import { listCalendar } from "@/lib/keywords/actions";
import { ideaAllowance } from "@/lib/video/batches";
import { customerStatus } from "@/lib/video/customer-view";
import { savedVideosWhere, todaysIdeasWhere } from "@/lib/video/lists";
import { DAILY_BATCH_SIZE, EXTRA_BATCH_SIZE, MAX_IDEAS_PER_DAY } from "@/lib/video/formats";
import { FREE_FLOW_MAX_ARTICLES } from "@/lib/plans/free-flow";
import { STARTER_PLAN } from "@/lib/plans/starter";

import type { ChatPage } from "./config";

/**
 * What the assistant can look up: the same functions the RepGet pages show,
 * read for the one website the chat is about, each answer cut to what helps
 * (lists capped, long text shortened). Each tool names the page the
 * customer would open for more; the answer offers it as a button.
 */

export type ChatContext = {
  websiteId: string;
  /** The workspace that pays for the website: its credits, its free messages. */
  ownerOrgId: string;
  userId: string;
  access: "owner" | "editor";
  domain: string;
  brandName: string | null;
  /** The language the answer is written in (en, es, fr, it, de). */
  locale: string;
  /** "free": the Free plan (lib/plans/free-plan.ts), which is not a trial - it does not end. */
  level: "paid" | "trial" | "free";
  /** On Free with the Free 3-article flow on (lib/plans/free-flow.ts): three articles in all. */
  freeFlow?: boolean;
  /** On Starter, paid or in its trial (lib/usage.ts isStarterWebsite): what it has once a month, and what comes with Grow. */
  starter?: boolean;
};

/** The plan in the model's words. */
export function planWords({ level, freeFlow, starter }: Pick<ChatContext, "level" | "freeFlow" | "starter">): string {
  if (level === "free" && freeFlow) {
    return `Free plan (${FREE_FLOW_MAX_ARTICLES} articles in total, not per month: each next one is written the day after the one before it is live on the website; after the last one a paid plan is needed)`;
  }
  const name = level === "free" ? "Free plan" : level === "trial" ? "free trial" : "paid plan";
  if (starter && level !== "free") {
    return `${name} Starter (articles are spread over the month, ${STARTER_PLAN.auditsPerMonth} site audit and ${STARTER_PLAN.visibilityChecksPerMonth} AI visibility check with up to ${STARTER_PLAN.visibilityQuestions} questions a month; posts and Pins made from articles, topic clustering, the campaign calendar and the growth reports come with Grow)`;
  }
  return name;
}

type JsonSchema = { type: "object"; properties: Record<string, unknown>; required?: string[] };

export type ReadTool = {
  name: string;
  description: string;
  input_schema: JsonSchema;
  page: ChatPage | null;
  run: (ctx: ChatContext, input: Record<string, unknown>) => Promise<unknown>;
};

const short = (text: string | null | undefined, max = 160) => {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 3)}...` : line;
};
const day = (date: Date | string | null | undefined) => (date ? new Date(date).toISOString().slice(0, 10) : null);
const noInput: JsonSchema = { type: "object", properties: {} };

const titleFor = (ctx: ChatContext, title: string) => articleTitleText(title, isLocale(ctx.locale) ? ctx.locale : DEFAULT_LOCALE);

export const READ_TOOLS: ReadTool[] = [
  {
    name: "get_overview",
    description:
      "The website at a glance: today's article, recent wins, best articles, Google and AI-visibility headline figures, backlinks, the workspace's credits, the task list (Next actions, with each task's id), and the set-up steps still to do (connect the website, Google, AI tracking...), each with the page where it is done. Start here for broad questions like 'how is my website doing', 'what should I do first' or 'what is left to set up'.",
    input_schema: noInput,
    page: "dashboard",
    run: async (ctx) => {
      const [overview, tasks, setup] = await Promise.all([
        getDashboardOverview({ websiteId: ctx.websiteId, ownerOrgId: ctx.ownerOrgId, showCredits: ctx.access === "owner" }),
        getNextActions(ctx.websiteId, ctx.ownerOrgId, true),
        // The owner's: connecting the website and the accounts is theirs to do (lib/tasks/tasks.ts).
        getTasks(ctx.websiteId, ctx.ownerOrgId, ctx.access === "owner"),
      ]);
      return {
        website: { domain: ctx.domain, brand: ctx.brandName, plan: planWords(ctx) },
        // A held article's title marker, in words (lib/i18n/article-delivery.ts).
        todaysArticle: overview?.todaysArticle.ok && overview.todaysArticle.data
          ? { ...overview.todaysArticle, data: { ...overview.todaysArticle.data, title: titleFor(ctx, overview.todaysArticle.data.title) } }
          : overview?.todaysArticle,
        wins: overview?.wins,
        bestArticles: overview?.bestArticles,
        search: overview?.search,
        backlinks: overview?.backlinks,
        credits: overview?.credits ?? "only the workspace owner sees the credits",
        tasks: tasks.map((task) => ({ id: task.id, kind: task.kind, priority: task.priority, detail: short(task.detail && titleFor(ctx, task.detail)), page: task.href })),
        setupToDo: (setup?.setup ?? []).filter((step) => !step.done).map((step) => ({ step: step.id, optional: step.optional, page: step.href })),
      };
    },
  },
  {
    name: "get_search_performance",
    description:
      "Google Search Console and Google Analytics for a period: clicks, impressions, average position, sessions, the same figures for the period before, top queries and top pages. Use for traffic, rankings and 'which pages/keywords bring visitors'.",
    input_schema: { type: "object", properties: { days: { type: "integer", enum: [7, 28, 90], description: "Period length in days (default 28)." } } },
    page: "google",
    run: async (ctx, input) => {
      const days = [7, 28, 90].includes(Number(input.days)) ? Number(input.days) : 28;
      const report = await getPerformance(ctx.websiteId, days);
      if (!report.hasData) return { days, hasData: false, note: "No Google data yet: Google is not connected or has not reported this period." };
      return {
        days,
        ...report,
        topQueries: report.topQueries.slice(0, 10),
        topPages: report.topPages.slice(0, 10),
      };
    },
  },
  {
    name: "get_losing_traffic",
    description: "Pages that are losing clicks or visibility in Google compared with before, and pages to watch. Use for 'why did my traffic drop'.",
    input_schema: noInput,
    page: "losing_traffic",
    run: async (ctx) => {
      // The growth reports (/traffic) come with Grow: the assistant does not read them out on Starter.
      if (ctx.starter) return { available: false, note: "Which pages lose visitors is part of the growth reports, which come with the Grow plan." };
      const report = await getTrafficChanges(ctx.websiteId);
      return {
        ...report,
        losingClicks: report.losingClicks.slice(0, 10),
        losingVisibility: report.losingVisibility.slice(0, 10),
        watch: report.watch.slice(0, 10),
      };
    },
  },
  {
    name: "get_articles",
    description:
      "The website's articles (written, published, failed, drafts) and the planned articles still to be written (with their calendar item ids and dates). Use for content questions and before offering to write an article.",
    input_schema: noInput,
    page: "planned_articles",
    run: async (ctx) => {
      const [articles, plan] = await Promise.all([listArticles(ctx.websiteId), listCalendar(ctx.websiteId)]);
      const byStatus: Record<string, number> = {};
      for (const article of articles) byStatus[article.status] = (byStatus[article.status] ?? 0) + 1;
      const upcoming = plan.filter((item) => item.status === "planned");
      return {
        articlesByStatus: byStatus,
        recentArticles: articles
          .slice()
          .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
          .slice(0, 15)
          .map((a) => ({ title: short(titleFor(ctx, a.title), 120), keyword: a.targetKeyword, status: a.status, language: a.languageCode, updated: day(a.updatedAt), error: a.error ? short(a.error, 120) : undefined })),
        plannedCount: upcoming.length,
        planned: upcoming.slice(0, 20).map((item) => ({ calendarItemId: item.id, title: short(item.title, 120), keyword: item.targetKeyword, scheduledFor: day(item.scheduledFor) })),
      };
    },
  },
  {
    name: "get_website_health",
    description: "The latest website check (site audit): score, pages crawled, issue counts and the most important issues with their pages.",
    input_schema: noInput,
    page: "website_health",
    run: async (ctx) => {
      const { audit } = await getLatestAudit(ctx.websiteId);
      if (!audit) return { checked: false, note: "The website has not been checked yet." };
      return {
        checked: true,
        checkedOn: day(audit.createdAt),
        score: audit.score,
        pagesCrawled: audit.summary?.pagesCrawled,
        counts: audit.summary?.counts,
        topIssues: audit.summary?.topIssues,
        issues: audit.issues.slice(0, 15).map((issue) => ({ type: issue.type, severity: issue.severity, page: issue.url, detail: short(issue.detail, 140) })),
      };
    },
  },
  {
    name: "get_ai_visibility",
    /*
      The assistants are the ones the check really asks (lib/geo/engines.ts),
      in its own words: true with Claude alone, with ChatGPT and Gemini added
      once their keys are set, and with none ("not running"). Never "the only
      assistant", which stops being true the day a second one is asked.
    */
    description: `AI visibility: how often the AI assistants RepGet's check asks mention the brand for the tracked questions (${aiVisibilityWords()}), its score, the competitors named instead, and each question's latest result.`,
    input_schema: noInput,
    page: "ai_visibility",
    run: async (ctx) => {
      const geo = await getGeoOverview(ctx.websiteId);
      return {
        ...geo,
        prompts: geo.prompts
          .filter((prompt) => prompt.active)
          .slice(0, 12)
          .map((prompt) => ({ question: short(prompt.prompt, 140), mentioned: prompt.latest?.mentioned ?? null, position: prompt.latest?.position ?? null, checked: day(prompt.latest?.checkedAt) })),
      };
    },
  },
  {
    name: "get_backlinks",
    description: "The backlink exchange: whether the website takes part, links received and given this month, the credit balance for links, and recent link requests with their status.",
    input_schema: noInput,
    page: "backlinks",
    run: async (ctx) => {
      const [status, requests] = await Promise.all([getNetworkStatus(ctx.websiteId), listRequests(ctx.websiteId)]);
      return {
        status,
        recentRequests: requests.slice(0, 10).map((r) => ({ target: r.targetUrl, status: r.status, host: r.hostDomain, liveUrl: r.liveUrl, created: day(r.createdAt) })),
      };
    },
  },
  {
    name: "get_social",
    description: "Opportunities page (social media): the suggestions waiting (posts and replies, with platform; ready_to_post ones are posted by hand: copy the text, open the platform) and what was posted recently with its address. Suggestions need no connected account.",
    input_schema: noInput,
    page: "social",
    run: async (ctx) => {
      const since = new Date(Date.now() - 7 * 86_400_000);
      const [waiting, posted] = await Promise.all([
        db
          .select()
          .from(socialSuggestions)
          .where(and(eq(socialSuggestions.websiteId, ctx.websiteId), inArray(socialSuggestions.status, ["new", "draft", "scheduled", "failed"]), gte(socialSuggestions.createdAt, since)))
          .orderBy(desc(socialSuggestions.createdAt))
          .limit(12),
        db
          .select()
          .from(socialSuggestions)
          .where(and(eq(socialSuggestions.websiteId, ctx.websiteId), eq(socialSuggestions.status, "posted")))
          .orderBy(desc(socialSuggestions.postedAt))
          .limit(10),
      ]);
      const row = (s: typeof socialSuggestions.$inferSelect) => ({ platform: s.platform, kind: s.kind, status: s.status === "failed" ? "ready_to_post" : s.status, text: short(s.title ?? s.body, 140), thread: short(s.threadTitle, 100) || undefined });
      return { waiting: waiting.map(row), posted: posted.map((s) => ({ ...row(s), url: s.postedUrl, postedOn: day(s.postedAt) })) };
    },
  },
  {
    name: "get_videos",
    description: "Social Content page (videos and carousels): today's video ideas not yet made (with their idea ids, category, creative direction and whether a person must review them before automatic posting), the free idea allowance left today, videos being made or ready, and videos posted with their views.",
    input_schema: noInput,
    page: "videos",
    run: async (ctx) => {
      const since = new Date(Date.now() - 30 * 86_400_000);
      const [ideas, made, allowance] = await Promise.all([
        db
          .select()
          .from(videoIdeas)
          .where(todaysIdeasWhere(ctx.websiteId))
          .limit(MAX_IDEAS_PER_DAY),
        db
          .select()
          .from(videoIdeas)
          .where(
            or(
              savedVideosWhere(ctx.websiteId),
              and(eq(videoIdeas.websiteId, ctx.websiteId), inArray(videoIdeas.status, ["scheduled", "posting", "posted"]), gte(videoIdeas.updatedAt, since)),
            ),
          )
          .orderBy(desc(videoIdeas.updatedAt))
          .limit(15),
        ideaAllowance(ctx.websiteId),
      ]);
      return {
        ideasToday: ideas.map((idea) => ({
          ideaId: idea.id,
          title: short(idea.title, 100),
          format: idea.format,
          style: idea.style,
          category: idea.category,
          direction: idea.direction,
          // As the customer sees it: a failed make or publish is not mentioned (lib/video/customer-view.ts).
          status: customerStatus(idea),
          review: idea.reviewStatus === "none" ? undefined : { status: idea.reviewStatus, reasons: idea.reviewReasons },
        })),
        // Free: the day's ideas and extra batches; only making a video costs credits.
        ideaAllowance: {
          dailyIdeasWritten: allowance.dailyWritten,
          dailyIdeas: DAILY_BATCH_SIZE,
          extraBatchesLeft: allowance.extraLeft,
          extraBatchSize: EXTRA_BATCH_SIZE,
          busy: allowance.busy || undefined,
        },
        videos: made.map((idea) => ({ title: short(idea.title, 100), format: idea.format, status: customerStatus(idea), posted: day(idea.postedAt), stats: idea.stats ?? undefined })),
      };
    },
  },
  {
    name: "get_credits",
    description: "The workspace's credits: balance, reserved, available, the daily free credits the customer can claim with a check-in and what each action costs.",
    input_schema: noInput,
    page: "credits",
    run: async (ctx) => {
      if (ctx.access !== "owner") return { note: "Only the workspace owner can see the credits." };
      return creditOverview(ctx.ownerOrgId);
    },
  },
];

export function readTool(name: string): ReadTool | undefined {
  return READ_TOOLS.find((tool) => tool.name === name);
}

/** A tool's answer as text for the model, cut at `max` characters. */
export function toolText(value: unknown, max = 8000): string {
  const text = JSON.stringify(value, (_key, v) => (v === undefined ? undefined : v));
  return text.length > max ? `${text.slice(0, max)}... (cut)` : text;
}
