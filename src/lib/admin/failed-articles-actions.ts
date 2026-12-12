"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { failedArticleDismissedKey, openFailedArticles, type FailedArticleScope } from "@/lib/admin/failed-articles";
import { requireAdmin } from "@/lib/admin/guard";
import { isUuid } from "@/lib/blog/engagement";
import { db } from "@/lib/db";
import { articles, creditSettings, websites } from "@/lib/db/schema";

/**
 * Admin -> Articles: clearing a failed article from the menu badge, the
 * Articles notice and the overview (client, 2026-12-12;
 * lib/admin/failed-articles.ts). Administrators only, audited. The article
 * and its customer are not touched; a later failure counts again.
 */

type Answer = { ok: true } | { ok: false; error: string };

type FailedRow = { id: string; title: string; status: string; domain: string; organizationId: string };

async function articlesByIds(ids: string[]): Promise<FailedRow[]> {
  if (ids.length === 0) return [];
  return db
    .select({ id: articles.id, title: articles.title, status: articles.status, domain: websites.domain, organizationId: websites.organizationId })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(inArray(articles.id, ids));
}

function refresh() {
  revalidatePath("/admin/articles");
  revalidatePath("/admin");
}

async function dismiss(rows: FailedRow[], actorEmail: string) {
  const now = new Date();
  await db.transaction(async (tx) => {
    for (const row of rows) {
      await tx
        .insert(creditSettings)
        .values({ key: failedArticleDismissedKey(row.id), value: 1, updatedBy: actorEmail, updatedAt: now })
        .onConflictDoUpdate({ target: creditSettings.key, set: { value: 1, updatedBy: actorEmail, updatedAt: now } });
      await recordAdminAction(
        {
          actorEmail,
          action: "article.failure_dismissed",
          targetType: "article",
          targetId: row.id,
          organizationId: row.organizationId,
          summary: `Dismissed the failed article "${row.title || "Untitled article"}" on ${row.domain}`,
        },
        tx,
      );
    }
  });
}

/** One failed article, from its row in Admin -> Articles. */
export async function dismissFailedArticle(articleId: string): Promise<Answer> {
  const admin = await requireAdmin();
  if (!isUuid(articleId)) return { ok: false, error: "This article no longer exists." };
  const [row] = await articlesByIds([articleId]);
  if (!row) return { ok: false, error: "This article no longer exists." };
  if (row.status !== "failed") return { ok: false, error: `This article has not failed (it is ${row.status}).` };
  await dismiss([row], admin.email);
  refresh();
  return { ok: true };
}

/**
 * Every open failed article in a scope at once, so the button clears exactly
 * what its line counts: "recent" for the Articles notice (the menu badge's 30
 * days), "all" for the overview's row (every open failure).
 */
export async function dismissAllFailedArticles(scope: FailedArticleScope = "all"): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (scope !== "recent" && scope !== "all") return { ok: false, error: "Unknown set of failures." };
  const open = await openFailedArticles(500, scope);
  if (open.length === 0) return { ok: true, count: 0 };
  const rows = (await articlesByIds(open.map((article) => article.id))).filter((row) => row.status === "failed");
  await dismiss(rows, admin.email);
  refresh();
  return { ok: true, count: rows.length };
}
