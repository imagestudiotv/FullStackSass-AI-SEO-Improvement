"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { articles } from "@/lib/db/schema";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ARTICLES_APPROVAL_COPY } from "@/lib/i18n/dec17-articles-approval";
import { requireEditor } from "@/lib/websites/require-editor";
import { lockForEdit } from "@/lib/publishing/dispatch";
import { heldByChecks } from "./approval-policy";
import { reviewHashSql, sendToTeam, twoStepArticles } from "./review";

export async function approveArticleResearch(websiteId: string, articleId: string, form: FormData): Promise<void> {
  const guard = await requireEditor(z.string().uuid().parse(websiteId));
  if (!guard.ok) throw new Error(guard.error);
  z.string().uuid().parse(articleId);
  const expectedHash = z.string().regex(/^[a-f0-9]{64}$/).parse(form.get("revision"));
  if (form.get("reviewed") !== "yes") throw new Error("Review the article and its sources before approving.");
  // The two-step flow asks no approval of the customer: the team's covers the sources.
  if (await twoStepArticles()) throw new Error("The RepGet team checks this article's sources. Nothing is needed from you.");
  const heldByTeam = await db.transaction(async tx => {
    const [owned] = await tx.select({ id: articles.id }).from(articles)
      .where(and(eq(articles.id, articleId), eq(articles.websiteId, websiteId))).limit(1);
    if (!owned) throw new Error("Article not found");
    await lockForEdit(tx, articleId);
    /*
      Serious findings of the automatic checks are the team's to decide
      (approveArticle in lib/backlinks/managed.ts), not the customer's. Sent
      to their queue if it is not there yet, so nobody waits for an article
      nobody has.
    */
    const [current] = await tx.select().from(articles).where(eq(articles.id, articleId)).limit(1);
    if (current && heldByChecks(current)) {
      await sendToTeam(articleId, tx);
      return true;
    }
    const saved = await tx.update(articles).set({
      researchApprovedHash: expectedHash, researchApprovedBy: guard.context.userId, researchApprovedAt: new Date(),
    }).where(and(eq(articles.id, articleId), eq(articles.websiteId, websiteId),
      inArray(articles.status, ["draft", "published"]), eq(articles.researchReviewRequired, true),
      sql`${reviewHashSql} = ${expectedHash}`)).returning({ id: articles.id });
    if (!saved.length) throw new Error("The article changed. Refresh and review the latest saved version.");
    return false;
  });
  if (heldByTeam) throw new Error(ARTICLES_APPROVAL_COPY[await resolveAppLocale(guard.context.userId)].teamHasIt);
  revalidatePath(`/websites/${websiteId}/articles/${articleId}`);
  revalidatePath("/dashboard");
}
