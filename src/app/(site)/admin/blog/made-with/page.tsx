import { Eye, FileText } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ownArticlesPage } from "@/lib/admin/blog-made-with";
import { formatDate, formatNumber } from "@/lib/i18n/format";

import { AdminPage, AdminPageHeader } from "../../_ui/page";
import { AdminEmpty } from "../../_ui/states";
import { AdminStatus } from "../../_ui/status";
import { OwnArticleActions, OwnWebsiteNetworkSwitch, RestoreOwnArticle } from "./own-article-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "From RepGet's own website" };
/** Posting copies the article's pictures, which can take a while. */
export const maxDuration = 120;

const day = (date: Date) => formatDate(date, "en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Notice({ title, children }: { title: string; children: string }) {
  return (
    <div role="status" className="rounded-xl border border-warning/40 bg-warning-soft p-5 text-sm">
      <p className="font-medium">{title}</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}

/**
 * Admin -> Blog -> From RepGet's own website (client, 17 Dec 2026): the
 * finished articles RepGet wrote for its own website, waiting for a person to
 * read them and post them to "Made with RepGet", or to skip them. Nothing on
 * this page happens by itself (lib/blog/made-with/post.ts).
 */
export default async function OwnArticlesPage() {
  const data = await ownArticlesPage();

  return (
    <AdminPage>
      <AdminPageHeader
        back={{ href: "/admin/blog", label: "Blog" }}
        title="From RepGet's own website"
        description="Articles RepGet wrote for its own website. Read one, then post it to the blog category “Made with RepGet”, or skip it. Nothing is posted until you approve it."
        meta={
          data.state === "ready" ? (
            <span className="text-sm text-muted-foreground">
              {data.website.domain}, in the workspace {data.website.workspace}
            </span>
          ) : undefined
        }
      />

      {data.state === "not_ready" ? <Notice title="Not available yet">The database update for this page (migration 0129) has not been run.</Notice> : null}
      {data.state === "no_website" ? (
        <Notice title="RepGet's own website was not found">Add this website to the owner&apos;s workspace first. Its articles then appear here.</Notice>
      ) : null}

      {data.state === "ready" ? (
        <>
          {data.category ? null : (
            <Notice title="The category is missing">Add a category with the address “made-with-repget” in Admin, Blog, Categories. Articles can be posted after that.</Notice>
          )}

          <section aria-labelledby="waiting" className="space-y-3">
            <h2 id="waiting" className="text-lg font-semibold">
              Waiting ({formatNumber(data.waiting.length, "en")})
            </h2>
            {data.waiting.length === 0 ? (
              <div className="rounded-xl border bg-card">
                <AdminEmpty filtering={false} icon={FileText} noun="articles" title="No articles waiting" description="A finished article of RepGet's own website appears here until it is posted or skipped." />
              </div>
            ) : (
              <ul className="space-y-4">
                {data.waiting.map((article) => (
                  <li key={article.id} className="space-y-4 rounded-xl border bg-card p-5">
                    <div className="flex flex-wrap items-start gap-4">
                      {article.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a small thumbnail of a stored picture
                        <img src={article.imageUrl} alt="" loading="lazy" className="aspect-video w-40 shrink-0 rounded-lg border object-cover" />
                      ) : null}
                      <div className="min-w-0 flex-1 basis-64 space-y-1">
                        <p className="font-medium wrap-anywhere">{article.title}</p>
                        {article.description ? <p className="text-sm text-muted-foreground wrap-anywhere">{article.description}</p> : null}
                        <p className="text-xs text-muted-foreground">
                          Written {day(article.createdAt)}
                          {article.wordCount ? ` · ${formatNumber(article.wordCount, "en")} words` : ""}
                        </p>
                        {article.held ? (
                          <p className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                            <AdminStatus tone="warning" label={article.held === "pending_review" ? "Waiting for the team's review" : "Changed since it was approved"} />
                            <Link href={`/admin/network/${article.id}`} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                              Open the review
                            </Link>
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/admin/blog/made-with/${article.id}`} aria-label={`Preview ${article.title}`}>
                          <Eye aria-hidden="true" />
                          Preview
                        </Link>
                      </Button>
                      <OwnArticleActions id={article.id} canPost={!article.held && data.category} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <OwnWebsiteNetworkSwitch enabled={data.network.enabled} connected={data.network.connected} domain={data.website.domain} />

          {data.decided.length > 0 ? (
            <section aria-labelledby="decided" className="space-y-3">
              <h2 id="decided" className="text-lg font-semibold">
                Decided
              </h2>
              <ul className="divide-y rounded-xl border bg-card">
                {data.decided.map((article) => (
                  <li key={article.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium wrap-anywhere">{article.post?.title ?? article.title}</p>
                      <p className="text-xs text-muted-foreground wrap-anywhere">
                        {article.decision === "posted" ? "Posted" : "Skipped"} {day(article.decidedAt)} by {article.decidedBy}
                        {article.decision === "posted" && !article.post ? " · its blog post has been deleted since" : ""}
                        {article.post && article.post.status !== "published" ? " · the blog post is not published" : ""}
                      </p>
                    </div>
                    {article.decision === "skipped" ? (
                      <RestoreOwnArticle id={article.id} />
                    ) : article.post ? (
                      <div className="flex gap-2">
                        {article.post.status === "published" ? (
                          <Button asChild size="sm" variant="ghost">
                            <a href={article.post.path} target="_blank" rel="noopener noreferrer">
                              View
                            </a>
                          </Button>
                        ) : null}
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/admin/blog/${article.post.id}`}>Edit the post</Link>
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </AdminPage>
  );
}
