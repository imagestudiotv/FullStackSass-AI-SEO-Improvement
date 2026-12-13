import { notFound } from "next/navigation";

import { getBlogPostAdmin } from "@/lib/admin/blog";
import { blogQualityBadges } from "@/lib/admin/blog-rewrite";
import { listCategories } from "@/lib/blog/categories";
import { BlogPostEditor } from "../blog-post-editor";
import { QualityBadge } from "../quality-badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit post" };
/** "Draft with AI" (createBlogTranslation) runs from this page: a long post takes a minute or two to translate. */
export const maxDuration = 300;

export default async function AdminBlogPostPage({ params }: PageProps<"/admin/blog/[postId]">) {
  const { postId } = await params;
  // Guarded (requireAdmin) and UUID-checked: a malformed id is a 404. It runs before the unguarded listCategories.
  const post = await getBlogPostAdmin(postId);
  if (!post) notFound();
  // The new blog writer's quality check, when it wrote or rewrote this post (lib/blog/writer-v2/quality-check.ts).
  const quality = (await blogQualityBadges([post.id]))[post.id];
  const editor = <BlogPostEditor post={post} categories={await listCategories()} />;
  if (!quality) return editor;
  return (
    <>
      <div className="mx-auto mb-4 flex w-full max-w-[1440px] flex-wrap items-start gap-2 text-xs text-muted-foreground">
        <span className="pt-0.5">New blog writer, checked when it was written:</span>
        <QualityBadge quality={quality} />
      </div>
      {editor}
    </>
  );
}
