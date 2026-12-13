import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ARTICLE_BODY_CLASSES } from "@/app/(site)/(app)/websites/[websiteId]/articles/[articleId]/article-body-classes";
import { getBlogRewrite } from "@/lib/admin/blog-rewrite";
import { blogLocale, blogPath } from "@/lib/blog/locale";
import type { RewrittenText } from "@/lib/blog/rewrite/fields";
import { cn } from "@/lib/utils";

import { AdminPage, AdminPageHeader, AdminSection } from "../../../_ui/page";
import { AdminStatus, type StatusTone } from "../../../_ui/status";
import { QualityBadge } from "../../quality-badge";
import { RewriteActions } from "../rewrite-controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rewrite preview" };

const STATE: Record<string, { tone: StatusTone; label: string }> = {
  pending: { tone: "warning", label: "Waiting for you" },
  applied: { tone: "success", label: "Applied" },
  discarded: { tone: "neutral", label: "Discarded" },
  restored: { tone: "neutral", label: "Old text restored" },
};

const wordCount = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

/** One version of the post's text: short answer, TL;DR, body and FAQs, as stored (cleaned when it was saved). */
function TextColumn({ heading, text, lang }: { heading: string; text: RewrittenText; lang?: string }) {
  return (
    <AdminSection title={heading} description={`${wordCount(text.bodyHtml).toLocaleString("en-US")} words in the body · ${text.faqs.length} FAQs`}>
      <div lang={lang} className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Description</p>
          <p className="mt-1 text-sm">{text.description || <span className="text-muted-foreground">None</span>}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Short answer</p>
          <p className="mt-1 text-sm">{text.shortAnswer || <span className="text-muted-foreground">None</span>}</p>
        </div>
        {text.tldr.length > 0 ? (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">TL;DR</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
              {text.tldr.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {/* Sanitised when it was saved (lib/blog/post-fields.ts cleanBlogPost), as the blog shows it. */}
        <div className={cn("border-t pt-2", ARTICLE_BODY_CLASSES)} dangerouslySetInnerHTML={{ __html: text.bodyHtml }} />
        {text.faqs.length > 0 ? (
          <div className="border-t pt-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">FAQs</p>
            <dl className="mt-2 space-y-3 text-sm">
              {text.faqs.map((faq) => (
                <div key={faq.question}>
                  <dt className="font-medium">{faq.question}</dt>
                  <dd className={cn("text-muted-foreground", ARTICLE_BODY_CLASSES)} dangerouslySetInnerHTML={{ __html: faq.answer }} />
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
    </AdminSection>
  );
}

/** A rewrite beside the text it replaces (or replaced), with its check and the Apply / Discard / Restore buttons. */
export default async function BlogRewritePreviewPage({ params }: PageProps<"/admin/blog/rewrite/[rewriteId]">) {
  const { rewriteId } = await params;
  const rewrite = await getBlogRewrite(rewriteId);
  if (!rewrite) notFound();
  const state = STATE[rewrite.state] ?? STATE.pending;
  const lang = rewrite.locale === "en" ? undefined : rewrite.locale;
  const current = rewrite.state === "applied" ? "Before the rewrite (kept for Restore)" : "The text it replaces";

  return (
    <AdminPage>
      <AdminPageHeader
        back={{ href: "/admin/blog/rewrite", label: "Rewrite posts" }}
        title={<span lang={lang}>{rewrite.title}</span>}
        meta={
          <>
            <AdminStatus tone={state.tone} label={state.label} />
            <span className="font-mono text-xs">{blogPath(blogLocale(rewrite.locale), rewrite.slug)}</span>
            <span className="tabular-nums">AI cost ${rewrite.costUsd.toFixed(2)}</span>
            {rewrite.postId && rewrite.postStatus !== null ? (
              <Link href={`/admin/blog/${rewrite.postId}`} className="underline-offset-4 hover:underline">
                Open the post
              </Link>
            ) : null}
          </>
        }
        actions={
          rewrite.postStatus !== null ? (
            <RewriteActions rewriteId={rewrite.id} state={rewrite.state} editedSince={rewrite.editedSince} live={rewrite.postStatus === "published"} title={rewrite.title} />
          ) : null
        }
      />

      {rewrite.quality ? (
        <div className="text-sm">
          <QualityBadge quality={rewrite.quality} />
        </div>
      ) : null}
      {rewrite.editedSince ? (
        <p className="rounded-lg border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
          {rewrite.state === "pending"
            ? "The post was edited after this rewrite was written, so it cannot be applied: discard it and rewrite the post again, so those edits are not lost."
            : "The post was edited after this rewrite was applied: restoring also undoes those edits."}
        </p>
      ) : null}
      {rewrite.missingPictures.length > 0 ? (
        <div className="rounded-lg border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
          <p>
            {rewrite.missingPictures.length} of the post&apos;s pictures could not be carried into the rewrite, so it was not applied by itself. Applying it
            would lose them: add them to the post by hand afterwards, or discard it.
          </p>
          <ul className="mt-1 list-disc pl-5 break-all">
            {rewrite.missingPictures.map((picture) => (
              <li key={picture}>{picture}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {rewrite.warnings.length > 0 ? (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer select-none">
            {rewrite.warnings.length} thing{rewrite.warnings.length === 1 ? "" : "s"} to check
          </summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {rewrite.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <p className="text-sm text-muted-foreground">
        The title, search title, keyword, category, author, address, language, publish date, cover picture and translations stay as they are. Only the
        description, short answer, TL;DR, body and FAQs change.
      </p>

      <div className="grid gap-6 xl:grid-cols-2">
        <TextColumn heading="The rewrite" text={rewrite.rewrite} lang={lang} />
        <TextColumn heading={current} text={rewrite.backup} lang={lang} />
      </div>
    </AdminPage>
  );
}
