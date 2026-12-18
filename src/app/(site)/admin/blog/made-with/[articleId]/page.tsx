import { notFound } from "next/navigation";

import { BlogArticle } from "@/components/blog-article";
import { previewOwnArticle } from "@/lib/admin/blog-made-with";

import { AdminPage, AdminPageHeader } from "../../../_ui/page";
import { OwnArticleActions } from "../own-article-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preview of the blog post" };
/** Posting copies the article's pictures, which can take a while. */
export const maxDuration = 120;

/** One article of RepGet's own website, drawn as the blog will draw it, with the same two decisions as the list. */
export default async function OwnArticlePreviewPage({ params }: PageProps<"/admin/blog/made-with/[articleId]">) {
  const { articleId } = await params;
  // Guarded (requireAdmin) and UUID-checked inside.
  const preview = await previewOwnArticle(articleId);
  if (!preview) notFound();
  return (
    <AdminPage width="default">
      <AdminPageHeader
        back={{ href: "/admin/blog/made-with", label: "From RepGet's own website" }}
        title="Preview"
        description={
          preview.held
            ? "This article still waits for the team's review, so it cannot be posted yet. This is how it would look."
            : "This is how the blog post will look, banners included. The introduction becomes the Short answer; the contents list and the contact card are left out: the blog has its own."
        }
      />
      <OwnArticleActions id={preview.articleId} canPost={!preview.held} backToList />
      <div className="rounded-xl border bg-background px-4 pb-10 sm:px-8">
        <div className="mx-auto max-w-3xl">
          <BlogArticle post={preview.post} />
        </div>
      </div>
    </AdminPage>
  );
}
