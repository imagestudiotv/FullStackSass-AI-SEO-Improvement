"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Eye,
  ImageIcon,
  Languages,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { BlogArticle } from "@/components/blog-article";
import { ImagePicker, type PickerImage, type PickerScopes } from "@/components/image-picker";
import { PostCover } from "@/components/post-cover";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createBlogTranslation,
  deleteBlogPost,
  saveBlogPost,
  type AdminBlogPost,
  type BlogPostInput,
} from "@/lib/admin/blog";
import { listBlogImagesForPicker } from "@/lib/admin/blog-images";
import { previewHtml } from "@/lib/articles/use-draft";
import { keywordReport, SEARCH_LIMITS, SEO_TITLE_TARGET, splitKeywords, type KeywordReport } from "@/lib/blog/keywords";
import { BLOG_LOCALES, blogLocale, blogPath, LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import {
  blogSlug,
  categoryText,
  FAQ_ANSWER_LIMIT,
  hasText,
  readingMinutes,
  type BlogCategoryInfo,
  type BlogFeaturedImage,
  type BlogPost,
} from "@/lib/blog/shared";
import { COMPANY_NAME } from "@/lib/config/site";
import type { Locale } from "@/lib/i18n/config";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { siteUrl } from "@/lib/site-url";
import { SNIPPET_LIMITS } from "@/lib/tools/snippet";
import { cn } from "@/lib/utils";

import { AdminFacts, AdminPage, AdminPageHeader, AdminSection } from "../_ui/page";
import { AdminStatus } from "../_ui/status";
import { useUnsavedChanges } from "../_ui/use-unsaved-changes";
import { ConfirmDialog } from "./confirm-dialog";
import { adminBlogPath } from "./languages";
import { postStatus } from "./post-status";
import { uploadBlogPicture } from "./upload-picture";
import { BusinessField } from "./business-field";
import { BusinessProfileField } from "./business-profile-field";
import { EMPTY_BUSINESS } from "@/lib/blog/business";
import { EMPTY_PROFILE } from "@/lib/discover/profile-fields";
import { TLDR_LIMITS, tldrPoints } from "@/lib/blog/tldr";

const TEXTAREA =
  "flex w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

/**
 * The server's limits (lib/admin/blog.ts, clean()). Mirrored as maxLength so
 * nothing is cut off silently on save; the server still enforces them. A FAQ
 * answer's (FAQ_ANSWER_LIMIT) is HTML, which no maxLength can hold to: FaqRows
 * warns past it instead.
 */
const LIMITS = { title: 200, description: 300, author: 100, shortAnswer: 1000, question: 300, sourceLabel: 200, rows: 30 };
/** A featured image's description: the server's limit (lib/blog/image-files.ts), the picker's too. */
const ALT_MAX = 300;
/** What search results show of a description (the free audit's limit); longer is saved but cut off there. */
const DESCRIPTION_TARGET = SNIPPET_LIMITS.metaMax;

/** Why the post cannot be saved while a picture is still on its way to storage. */
const UPLOADING = "Wait for the picture to finish uploading, then save.";

/** A version conflict (saveBlogPost / deleteBlogPost): someone else saved since this copy was opened. */
const CONFLICT = /changed after you opened it/i;
/** Shown when a server action throws instead of answering (expired session, database or network error). */
const UNEXPECTED =
  "The server did not finish this - the connection or the server failed. Your edits are still here. Try again; if it keeps failing, check the server logs.";

type Action = "draft" | "publish" | "save" | "unpublish" | "delete";
type Confirm = "publish" | "unpublish" | "delete" | "discard";
type Failure = { action: Action; message: string; conflict: boolean };

const RUNNING: Record<Action, string> = {
  draft: "Saving draft…",
  publish: "Publishing…",
  save: "Saving…",
  unpublish: "Unpublishing…",
  delete: "Deleting…",
};
const FAILED: Record<Action, string> = {
  draft: "Not saved",
  publish: "Not published",
  save: "Not saved",
  unpublish: "Not unpublished",
  delete: "Not deleted",
};
const DONE: Record<Exclude<Action, "delete">, string> = {
  draft: "Draft saved",
  publish: "Published - the post is live on the blog",
  save: "Saved - the live post is updated",
  unpublish: "Unpublished - the post is a draft again",
};

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const day = (date: Date) => formatDate(date, "en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const when = (date: Date) =>
  `${formatDate(date, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

/**
 * What the picture button suggests: the pictures in the post's language
 * first (client, 2026-10-15: "we need to separate the images suggestions for
 * each language" - an Italian post's pictures have Italian words in them),
 * or every picture, for one that suits any language. lib/admin/blog-images.ts
 * says which language a picture is in.
 */
function pictureScopes(locale: Locale): PickerScopes {
  const language = LANGUAGE_NAMES_EN[locale];
  return {
    label: "Pictures to show",
    options: [
      { value: locale, label: language, empty: `No ${language} pictures yet - upload one, or choose All languages.` },
      { value: "all", label: "All languages" },
    ],
  };
}

function fromPost(post: AdminBlogPost | null, firstCategory: string, newLocale: Locale): BlogPostInput {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    description: post?.description ?? "",
    seoTitle: post?.seoTitle ?? "",
    primaryKeyword: post?.primaryKeyword ?? "",
    // Shown in one field as "a, b" (the field joins entries with ","); the save trims the spaces again.
    secondaryKeywords: (post?.secondaryKeywords ?? []).map((keyword, index) => (index === 0 ? keyword : ` ${keyword}`)),
    breadcrumbLabel: post?.breadcrumbLabel ?? "",
    category: post?.category ?? firstCategory,
    author: post?.author ?? "RepGet team",
    shortAnswer: post?.shortAnswer ?? "",
    tldr: post?.tldr ?? [],
    bodyHtml: post?.bodyHtml ?? "",
    faqs: post?.faqs ?? [],
    sources: post?.sources ?? [],
    featuredImage: post?.featuredImage ?? null,
    business: post?.business ?? EMPTY_BUSINESS,
    businessProfile: post?.businessProfile ?? EMPTY_PROFILE,
    locale: post?.locale ?? newLocale,
  };
}

/**
 * Writing one blog post: the content in the main column (title, short
 * answer, the text in the same editor articles use, FAQs and sources), and
 * an inspector beside it for how the post is published - status, address,
 * category, author, how it appears in search (SEO title, description,
 * keywords, breadcrumb), and unpublishing or deleting.
 * The Preview tab shows the post exactly as the blog renders it (the shared
 * BlogArticle), unsaved changes included.
 *
 * Buttons follow the post's state: a draft is saved or published; a
 * published post's changes are saved straight to the live post, or it is
 * unpublished. A post's language is chosen when it is created; an English
 * post can be given a translation per language (drafted by AI or copied to
 * translate by hand), and a translation marked "needs review" can only be
 * published once someone ticks that a native speaker has corrected it. Each save carries the version it started from, so a second
 * administrator's older copy cannot overwrite the first's work. The bar says
 * at all times whether the copy on screen is saved, being saved, or failed.
 */
export function BlogPostEditor({
  post,
  categories,
  newLocale = "en",
}: {
  post: AdminBlogPost | null;
  /** The blog's categories (Admin -> Blog), in their order. */
  categories: BlogCategoryInfo[];
  /** The language a new post starts in: the tab it was started from on Admin -> Blog. */
  newLocale?: Locale;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const firstCategory = categories[0]?.name ?? "";
  const [draft, setDraft] = useState<BlogPostInput>(() => fromPost(post, firstCategory, newLocale));
  const [saved, setSaved] = useState<BlogPostInput>(() => fromPost(post, firstCategory, newLocale));
  const [version, setVersion] = useState(post?.version ?? 0);
  const [status, setStatus] = useState(post?.status ?? "draft");
  // The address is permanent once the post has been published, even if it is unpublished later.
  const [locked, setLocked] = useState(Boolean(post?.publishedAt));
  /** Which action is running, so its own button shows the spinner. */
  const [running, setRunning] = useState<Action | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  /** Set when the operator chose to throw their edits away and load the stored post. */
  const [discarding, setDiscarding] = useState(false);
  /** A translation still marked "needs review", and whether the operator has ticked that it was reviewed. */
  const [needsReview, setNeedsReview] = useState(Boolean(post?.needsReview));
  const [reviewed, setReviewed] = useState(false);
  /** The language a translation is being started in, while it runs. */
  const [translating, setTranslating] = useState<string | null>(null);
  /**
   * Pictures still uploading (into the text or as the featured image). The
   * post cannot be saved meanwhile: "saved" would not include them.
   */
  const [uploads, setUploads] = useState(0);
  const uploading = uploads > 0;

  const live = status === "published";
  const locale = blogLocale(draft.locale);
  /** "/blog/" or "/it/blog/": where the post lives. */
  const prefix = `${blogPath(locale)}/`;
  const blockedByReview = needsReview && !reviewed;
  const unsaved = JSON.stringify(draft) !== JSON.stringify(saved);
  const slug = blogSlug(draft.slug.trim() || draft.title);
  /** A new post's first save: it moves to its own page when done, so typing meanwhile would be lost. */
  const creating = pending && !post;
  const categoryMissing = draft.category !== "" && !categories.some((category) => category.name === draft.category);

  // Leaving with unsaved changes asks first: reload, closing the tab, and in-app links.
  useUnsavedChanges(unsaved && !discarding);

  useEffect(() => {
    // Runs after the guard above has been removed, so the reload does not ask again.
    if (discarding) window.location.reload();
  }, [discarding]);

  function set<K extends keyof BlogPostInput>(key: K, value: BlogPostInput[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function fail(action: Action, message: string) {
    toast.error(message);
    setFailure({ action, message, conflict: CONFLICT.test(message) });
    setConfirming(null);
  }

  function save(action: Exclude<Action, "delete">) {
    // The buttons are off meanwhile; this catches a confirmation opened before the upload began.
    if (uploading) {
      toast.error(UPLOADING);
      return;
    }
    const nextStatus = action === "publish" || action === "save" ? "published" : "draft";
    const sent = draft;
    setRunning(action);
    setFailure(null);
    start(async () => {
      let result: Awaited<ReturnType<typeof saveBlogPost>>;
      try {
        result = await saveBlogPost({
          id: post?.id ?? null,
          expectedVersion: version,
          status: nextStatus,
          post: sent,
          ...(needsReview && reviewed ? { reviewed: true } : {}),
        });
      } catch (error) {
        console.error("[admin/blog] saving the post failed", error);
        fail(action, UNEXPECTED);
        return;
      }
      if (!result.ok) {
        fail(action, result.error);
        return;
      }
      setConfirming(null);
      toast.success(DONE[action]);
      if (!post) {
        // The post exists now: continue on its own page.
        router.replace(`/admin/blog/${result.data.id}`);
        return;
      }
      // The address as stored (made from the title when the field was left empty).
      const stored = { ...sent, slug: result.data.slug };
      setSaved(stored);
      setDraft((current) => (current === sent ? stored : { ...current, slug: result.data.slug }));
      setVersion(result.data.version);
      setStatus(result.data.status);
      setNeedsReview(result.data.needsReview);
      if (result.data.status === "published") setLocked(true);
      router.refresh();
    });
  }

  /** Starts a translation (lib/admin/blog.ts createBlogTranslation) and opens it. */
  function translate(target: string, mode: "ai" | "copy") {
    if (!post) return;
    setTranslating(target);
    start(async () => {
      try {
        const result = await createBlogTranslation({ sourceId: post.id, locale: target, mode });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(
          result.data.existed
            ? "That translation already exists - opening it"
            : mode === "ai"
              ? "Draft written - read it, then have a native speaker correct it before publishing"
              : "Draft made from the English text - translate it by hand, then publish",
        );
        router.push(`/admin/blog/${result.data.id}`);
      } catch (error) {
        console.error("[admin/blog] starting the translation failed", error);
        toast.error(UNEXPECTED);
      } finally {
        setTranslating(null);
      }
    });
  }

  function remove() {
    if (!post) return;
    setRunning("delete");
    setFailure(null);
    start(async () => {
      let result: Awaited<ReturnType<typeof deleteBlogPost>>;
      try {
        result = await deleteBlogPost({ id: post.id, expectedVersion: version });
      } catch (error) {
        console.error("[admin/blog] deleting the post failed", error);
        fail("delete", UNEXPECTED);
        return;
      }
      if (!result.ok) {
        fail("delete", result.error);
        return;
      }
      setConfirming(null);
      toast.success("Post deleted");
      router.replace(adminBlogPath(locale));
    });
  }

  /** Stores a picture as one of this language's (pictureScopes) and returns its address; null after saying why not. */
  async function uploadImage(file: File): Promise<string | null> {
    setUploads((count) => count + 1);
    try {
      // Straight to storage, so a picture over a server action's 1 MB body limit arrives too (upload-picture.ts). Never throws.
      const result = await uploadBlogPicture(file, locale);
      if (!result.ok) {
        toast.error(result.error);
        return null;
      }
      return result.url;
    } finally {
      setUploads((count) => count - 1);
    }
  }

  /** The post as the blog would render it now, from the working copy. */
  const draftCategory = categories.find((category) => category.name === draft.category);
  const preview: BlogPost = {
    slug: slug || "untitled",
    title: draft.title.trim() || "Untitled post",
    description: draft.description,
    category: draft.category,
    // Under its name in the post's language, as the public page shows it.
    categoryLabel: draftCategory ? categoryText(draftCategory, locale).name : undefined,
    categorySlug: draftCategory?.slug ?? blogSlug(draft.category),
    publishedAt: (post?.publishedAt ?? new Date()).toISOString().slice(0, 10),
    // As the public page shows it (lib/blog/posts.ts): only a revision on a later day reads as an update.
    updatedAt:
      post?.revisedAt && post.publishedAt && isoDay(post.revisedAt) > isoDay(post.publishedAt)
        ? isoDay(post.revisedAt)
        : undefined,
    author: draft.author.trim() || "RepGet team",
    readingMinutes: 0,
    shortAnswer: draft.shortAnswer.trim() || undefined,
    tldr: tldrPoints(draft.tldr ?? []),
    faqs: draft.faqs
      .filter((faq) => faq.question.trim() && hasText(faq.answer))
      .map((faq) => ({ question: faq.question.trim(), answer: previewHtml(faq.answer) })),
    sources: draft.sources.filter((source) => /^https?:\/\//i.test(source.url.trim())).map((source) => ({
      label: source.label.trim() || source.url.trim(),
      url: source.url.trim(),
    })),
    body: previewHtml(draft.bodyHtml),
    featuredImage: draft.featuredImage ?? undefined,
    locale,
  };
  preview.readingMinutes = readingMinutes(preview);

  const badge = postStatus(status, locked);
  const address = locked ? saved.slug : slug;
  const keywords = keywordReport({ ...draft, slug: address });

  return (
    <AdminPage width="default">
      <AdminPageHeader
        // Back to the list of the post's language (Admin -> Blog's tabs).
        back={{ href: adminBlogPath(locale), label: `${LANGUAGE_NAMES_EN[locale]} posts` }}
        title={post ? saved.title || "Untitled post" : "New post"}
        description={live ? "Live on the blog. Saved changes go live at once." : "Not on the blog. Only administrators can see it."}
        meta={<AdminStatus tone={badge.tone} label={badge.label} icon={badge.icon} title={badge.title} />}
      />

      <Tabs defaultValue="edit" className="flex-col gap-4">
        {/* The action bar: which view, whether the copy on screen is saved, and the publishing buttons. Sticks under the top bar. */}
        <div className="z-20 border-b bg-admin-canvas py-2 md:sticky md:top-16 md:flex md:h-14 md:items-center md:py-0">
          <div className="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <TabsList className="shrink-0">
                <TabsTrigger value="edit" className="px-2.5">
                  <Pencil aria-hidden="true" />
                  Edit
                </TabsTrigger>
                <TabsTrigger value="preview" className="px-2.5">
                  <Eye aria-hidden="true" />
                  Preview
                </TabsTrigger>
              </TabsList>
              <SaveState
                pending={pending}
                running={running}
                creating={creating}
                failure={failure}
                unsaved={unsaved}
                isNew={!post}
                uploading={uploading}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:flex-nowrap">
              {live ? (
                <>
                  <Button variant="ghost" asChild className="text-muted-foreground hover:text-foreground">
                    <a href={`${prefix}${saved.slug || slug}`} target="_blank" rel="noopener noreferrer">
                      View on the blog
                      <ExternalLink aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    disabled={pending || discarding || uploading || !unsaved}
                    title={uploading ? UPLOADING : undefined}
                    onClick={() => save("save")}
                  >
                    {pending && running === "save" ? <Spinner /> : null}
                    Save changes
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={pending || discarding || uploading || (!unsaved && Boolean(post))}
                    title={uploading ? UPLOADING : undefined}
                    onClick={() => save("draft")}
                  >
                    {pending && running === "draft" ? <Spinner /> : null}
                    Save draft
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    disabled={pending || discarding || uploading || blockedByReview}
                    title={uploading ? UPLOADING : blockedByReview ? "Tick “Reviewed by a native speaker” under Language first" : undefined}
                    onClick={() => setConfirming("publish")}
                  >
                    {pending && running === "publish" ? <Spinner /> : null}
                    Publish
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {failure ? (
          <FailureNotice
            failure={failure}
            postId={post?.id ?? null}
            onDiscard={() => (unsaved ? setConfirming("discard") : setDiscarding(true))}
            onDismiss={() => setFailure(null)}
          />
        ) : null}

        <div
          className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]"
          inert={creating}
          aria-busy={creating || undefined}
        >
          <div className="min-w-0">
            {/* Kept mounted while previewing, so the text editor keeps its undo history and HTML view. */}
            <TabsContent value="edit" forceMount className="space-y-6 data-[state=inactive]:hidden">
              <AdminSection id="post-content" title="Content" description="The title, and the short answer shown above the text.">
                <div className="space-y-5">
                  <Field
                    id="blog-title"
                    label="Title"
                    counter={draft.title.length > LIMITS.title - 40 ? <Counter value={draft.title.length} limit={LIMITS.title} /> : null}
                  >
                    <Input
                      id="blog-title"
                      value={draft.title}
                      maxLength={LIMITS.title}
                      onChange={(e) => set("title", e.target.value)}
                      className="h-10 text-base font-medium md:text-base"
                    />
                  </Field>

                  <Field
                    id="blog-short-answer"
                    label="Short answer (optional)"
                    hint="One plain paragraph shown above the article: the point, for readers who will not scroll."
                    counter={draft.shortAnswer ? <Counter value={draft.shortAnswer.length} limit={LIMITS.shortAnswer} /> : null}
                  >
                    <textarea
                      id="blog-short-answer"
                      rows={3}
                      maxLength={LIMITS.shortAnswer}
                      className={TEXTAREA}
                      value={draft.shortAnswer}
                      onChange={(e) => set("shortAnswer", e.target.value)}
                      aria-describedby="blog-short-answer-hint"
                    />
                  </Field>

                  <Field
                    id="blog-tldr"
                    label="TL;DR (optional)"
                    hint={`One point a line, ${TLDR_LIMITS.points} at most: shown in a box after the short answer and the tool banner. Empty: no box.`}
                  >
                    <textarea
                      id="blog-tldr"
                      rows={4}
                      className={TEXTAREA}
                      // Kept line by line while typing (blank lines too); the save tidies it (lib/blog/tldr.ts).
                      value={(draft.tldr ?? []).join("\n")}
                      onChange={(e) => set("tldr", e.target.value.split("\n"))}
                      aria-describedby="blog-tldr-hint"
                    />
                  </Field>
                </div>
              </AdminSection>

              <AdminSection
                id="post-text"
                title="Text"
                description="Headings (H2) become the post's contents list. Every link is followed (dofollow); links to other sites open in a new tab. To mark one link nofollow or sponsored, put the caret on it and choose in the link menu. Click a picture to replace it or edit its description (alt text). The picture button suggests the pictures in this post's language."
              >
                {/* The editor's own toolbar is sticky; park it under the admin top bar (and the action bar from md up). */}
                <div className="[&_.sticky]:top-16 [&_.sticky]:z-10 md:[&_.sticky]:top-30">
                  <RichTextEditor
                    value={draft.bodyHtml}
                    onChange={(bodyHtml) => setDraft((current) => ({ ...current, bodyHtml }))}
                    onUploadImage={uploadImage}
                    // Pictures already uploaded for the blog, to use again (Admin -> Blog -> Images): this language's, or all.
                    onListImages={listBlogImagesForPicker}
                    imageScopes={pictureScopes(locale)}
                    ariaLabel="Post text"
                    linkRel
                  />
                </div>
              </AdminSection>

              <AdminSection
                id="post-faq"
                title="FAQ"
                description="Optional. Questions shown after the post, and given to search engines as FAQ data."
                actions={<RowCount count={draft.faqs.length} noun="question" />}
              >
                <FaqRows faqs={draft.faqs} onChange={(faqs) => set("faqs", faqs)} />
              </AdminSection>

              <AdminSection
                id="post-sources"
                title="Sources"
                description="Optional. Where the post's claims come from, listed at the end."
                actions={<RowCount count={draft.sources.length} noun="source" />}
              >
                <SourceRows sources={draft.sources} onChange={(sources) => set("sources", sources)} />
              </AdminSection>

              <AdminSection
                id="post-featured-image"
                title="Featured image"
                description="Optional. The post's own cover: shown at the top of the post, on its cards and in shared links. Without one the post keeps its drawn cover."
              >
                <FeaturedImageField
                  value={draft.featuredImage ?? null}
                  saved={saved.featuredImage ?? null}
                  locale={locale}
                  onChange={(featuredImage) => set("featuredImage", featuredImage)}
                  onUpload={uploadImage}
                  preview={preview}
                />
              </AdminSection>

              <AdminSection
                id="post-business"
                title="Business"
                description="Optional. For a post in Customer stories: the business it is about, shown on the homepage's customer stories, in Earn Credits' Discover businesses and - with a profile address - in the customer directory (/discover)."
              >
                <BusinessField
                  value={draft.business ?? EMPTY_BUSINESS}
                  scopes={pictureScopes(locale)}
                  onChange={(business) => set("business", business)}
                  onUpload={uploadImage}
                />
                <BusinessProfileField
                  value={draft.businessProfile ?? EMPTY_PROFILE}
                  name={(draft.business ?? EMPTY_BUSINESS).name}
                  locale={locale}
                  onChange={(businessProfile) => set("businessProfile", businessProfile)}
                />
              </AdminSection>
            </TabsContent>

            <TabsContent value="preview">
              <AdminSection id="post-preview" title="Preview" description="The post as the blog shows it, from the copy on screen.">
                {unsaved ? (
                  <p role="status" className="mb-2 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    This preview includes changes you have not saved yet.
                  </p>
                ) : null}
                {/* The post exactly as the blog renders it (components/blog-article.tsx). */}
                <div className="mx-auto max-w-3xl pb-4">
                  <BlogArticle post={preview} />
                </div>
              </AdminSection>
            </TabsContent>
          </div>

          <aside aria-label="Post settings" className="grid min-w-0 items-start gap-6 md:grid-cols-2 xl:grid-cols-1">
            <AdminSection id="post-publishing" title="Publishing">
              <AdminFacts
                className="sm:grid-cols-[minmax(96px,auto)_1fr]"
                items={[
                  { label: "Status", value: <AdminStatus tone={badge.tone} label={badge.label} icon={badge.icon} title={badge.title} /> },
                  {
                    label: "Address",
                    value: (
                      <span className="inline-flex max-w-full items-start gap-1 font-mono text-xs">
                        {locked ? (
                          <>
                            <Lock className="mt-0.5 size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="sr-only">Fixed: </span>
                          </>
                        ) : null}
                        <span className="wrap-anywhere">
                          {prefix}
                          {address || "…"}
                        </span>
                      </span>
                    ),
                  },
                  {
                    label: "First published",
                    value: post?.publishedAt ? <time dateTime={post.publishedAt.toISOString()}>{day(post.publishedAt)}</time> : "Not yet",
                  },
                  ...(post?.revisedAt
                    ? [{ label: "Revised", value: <time dateTime={post.revisedAt.toISOString()}>{day(post.revisedAt)}</time> }]
                    : []),
                  {
                    label: "Last saved",
                    value: post ? (
                      <span className="block">
                        <time dateTime={post.updatedAt.toISOString()} className="tabular-nums">
                          {when(post.updatedAt)}
                        </time>
                        {post.updatedBy ? <span className="block text-xs text-muted-foreground wrap-anywhere">by {post.updatedBy}</span> : null}
                      </span>
                    ) : (
                      "Not saved yet"
                    ),
                  },
                ]}
              />
            </AdminSection>

            <AdminSection
              id="post-language"
              title="Language"
              description={
                post
                  ? `This post is in ${LANGUAGE_NAMES_EN[locale]}, at ${prefix}….`
                  : "The language the post is written in. English posts are at /blog/…, the others at /it/blog/…, /de/blog/… and so on."
              }
            >
              <div className="space-y-4">
                {!post ? (
                  <Select value={locale} onValueChange={(value) => set("locale", value)}>
                    <SelectTrigger id="blog-locale" className="w-full" aria-label="Language">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BLOG_LOCALES.map((option) => (
                        <SelectItem key={option} value={option}>
                          {LANGUAGE_NAMES_EN[option]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}

                {post?.original ? (
                  <p className="text-sm">
                    Translation of{" "}
                    <Link href={`/admin/blog/${post.original.id}`} className="font-medium underline underline-offset-4">
                      {post.original.title}
                    </Link>
                    .
                  </p>
                ) : null}

                {needsReview ? (
                  <div className="space-y-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm">
                    <p className="flex items-start gap-2 font-medium text-warning">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      Needs review before publishing
                    </p>
                    <p className="text-muted-foreground">
                      This translation was drafted by AI, or drafted manually from the English post. Have a native speaker read and correct it -
                      the title, headings and keywords especially - then tick the box and publish.
                    </p>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-primary"
                        checked={reviewed}
                        onChange={(e) => setReviewed(e.target.checked)}
                      />
                      <span>Reviewed by a native speaker</span>
                    </label>
                  </div>
                ) : null}

                {post && !post.original && post.locale === "en" ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Translations</p>
                    <ul className="divide-y rounded-lg border">
                      {BLOG_LOCALES.filter((option) => option !== "en").map((option) => {
                        const existing = post.translations.find((translation) => translation.locale === option);
                        return (
                          <li key={option} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                            <span className="font-medium">{LANGUAGE_NAMES_EN[option]}</span>
                            {existing ? (
                              <Link href={`/admin/blog/${existing.id}`} className="text-xs underline underline-offset-4">
                                {existing.status === "published" ? "Published" : "Draft"}
                                {existing.needsReview ? " · needs review" : ""}
                              </Link>
                            ) : (
                              <span className="flex flex-wrap gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={pending || unsaved}
                                  onClick={() => translate(option, "ai")}
                                >
                                  {translating === option ? <Spinner /> : <Languages aria-hidden="true" />}
                                  Draft with AI
                                </Button>
                                {/* Client, 22 Dec 2026: "Draft manually" - the English text as a starting point, to translate and edit by hand. */}
                                <Button type="button" size="sm" variant="ghost" disabled={pending || unsaved} onClick={() => translate(option, "copy")}>
                                  <Pencil aria-hidden="true" />
                                  Draft manually
                                </Button>
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      {unsaved
                        ? "Save your changes first: a translation is made from the saved post."
                        : "“Draft with AI” translates and adapts the saved post (a minute or two for a long one). “Draft manually” makes the draft from the English text and opens it, for you to translate and edit by hand. Either way it starts as a draft that needs a native speaker's review."}
                    </p>
                  </div>
                ) : null}
              </div>
            </AdminSection>

            <AdminSection id="post-details" title="Address and category">
              <div className="space-y-5">
                <Field
                  id="blog-slug"
                  label="Address"
                  hint={
                    locked ? (
                      <span className="inline-flex items-start gap-1">
                        <Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                        <span className="wrap-anywhere">
                          {prefix}
                          {saved.slug} - fixed now that the post has been published: changing it would break every link to it.
                        </span>
                      </span>
                    ) : (
                      <span className="wrap-anywhere">
                        {prefix}
                        {slug || "…"} - leave it empty to make it from the title. It cannot change after publishing.
                      </span>
                    )
                  }
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground" aria-hidden="true">
                      {prefix}
                    </span>
                    <Input
                      id="blog-slug"
                      value={draft.slug}
                      placeholder={blogSlug(draft.title) || "made-from-the-title"}
                      onChange={(e) => set("slug", e.target.value)}
                      disabled={locked}
                      aria-describedby="blog-slug-hint"
                      className={cn("font-mono text-xs md:text-xs", locale === "en" ? "pl-14" : "pl-[4.75rem]")}
                    />
                  </div>
                </Field>

                <Field
                  id="blog-category"
                  label="Category"
                  hint={
                    categories.length === 0 ? (
                      <span className="text-warning">
                        There are no categories yet, and a post needs one to be saved.{" "}
                        <Link href="/admin/blog#categories" className="font-medium underline underline-offset-4">
                          Add a category
                        </Link>
                      </span>
                    ) : categoryMissing ? (
                      <span className="text-warning wrap-anywhere">
                        “{draft.category}” was renamed or deleted after this post was opened. Choose a category before saving.
                      </span>
                    ) : (
                      "The section of the blog the post appears in."
                    )
                  }
                >
                  <Select value={draft.category} onValueChange={(value) => set("category", value)} disabled={categories.length === 0 && !draft.category}>
                    <SelectTrigger id="blog-category" className="w-full" aria-describedby="blog-category-hint">
                      <SelectValue placeholder={categories.length === 0 ? "No categories yet" : "Choose a category"} />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryMissing ? <SelectItem value={draft.category}>{draft.category} (no longer exists)</SelectItem> : null}
                      {categories.map((category) => (
                        <SelectItem key={category.name} value={category.name}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field
                  id="blog-author"
                  label="Author"
                  hint="Shown as the byline. Empty means RepGet team; “RepGet team” links to the team's author page."
                >
                  <Input
                    id="blog-author"
                    value={draft.author}
                    maxLength={LIMITS.author}
                    onChange={(e) => set("author", e.target.value)}
                    aria-describedby="blog-author-hint"
                  />
                </Field>
              </div>
            </AdminSection>

            <AdminSection id="post-search" title="Search and cards" description="How the post appears in search results and when it is shared.">
              <div className="space-y-5">
                <SearchPreview
                  prefix={prefix}
                  title={draft.seoTitle.trim() || `${draft.title.trim() || "Untitled post"} | ${COMPANY_NAME}`}
                  address={address}
                  description={draft.description}
                />

                <Field
                  id="blog-seo-title"
                  label="SEO title (optional)"
                  counter={draft.seoTitle ? <Counter value={draft.seoTitle.length} limit={SEO_TITLE_TARGET} /> : null}
                  hint={
                    draft.seoTitle.length > SEO_TITLE_TARGET
                      ? `Longer than search results show (about ${SEO_TITLE_TARGET} characters).`
                      : `The title in the browser tab and in search results, exactly as typed. Empty uses the title above, followed by “| ${COMPANY_NAME}”. The title stays the heading on the page.`
                  }
                >
                  <Input
                    id="blog-seo-title"
                    value={draft.seoTitle}
                    maxLength={SEARCH_LIMITS.seoTitle}
                    placeholder={draft.title.trim() || "Same as the title"}
                    onChange={(e) => set("seoTitle", e.target.value)}
                    aria-describedby="blog-seo-title-hint"
                  />
                </Field>

                <Field
                  id="blog-description"
                  label="Description"
                  counter={<Counter value={draft.description.length} limit={DESCRIPTION_TARGET} />}
                  hint={
                    draft.description.length > DESCRIPTION_TARGET
                      ? `Longer than search results show (about ${DESCRIPTION_TARGET} characters); up to ${LIMITS.description} are saved. Needed to publish.`
                      : "Shown under the title in search results and on the blog's cards. Needed to publish."
                  }
                >
                  <textarea
                    id="blog-description"
                    rows={4}
                    maxLength={LIMITS.description}
                    className={TEXTAREA}
                    value={draft.description}
                    onChange={(e) => set("description", e.target.value)}
                    aria-describedby="blog-description-hint"
                  />
                </Field>

                <Field
                  id="blog-primary-keyword"
                  label="Primary keyword (optional)"
                  hint="The search phrase this post is written for. It is never added to the page as hidden text: the checks below show where your writing uses it, and search engines get it in the post's structured data."
                >
                  <Input
                    id="blog-primary-keyword"
                    value={draft.primaryKeyword}
                    maxLength={SEARCH_LIMITS.keyword}
                    onChange={(e) => set("primaryKeyword", e.target.value)}
                    aria-describedby="blog-primary-keyword-hint"
                  />
                </Field>
                {keywords.primary.length > 0 ? <PrimaryKeywordChecks keyword={draft.primaryKeyword.trim()} report={keywords} /> : null}

                <Field
                  id="blog-secondary-keywords"
                  label="Secondary keywords (optional)"
                  counter={
                    keywords.secondary.length > 0 ? (
                      <Counter value={keywords.secondary.length} limit={SEARCH_LIMITS.secondaryKeywords} />
                    ) : null
                  }
                  hint={
                    keywords.secondary.length > SEARCH_LIMITS.secondaryKeywords
                      ? `Too many to save: up to ${SEARCH_LIMITS.secondaryKeywords}. Remove some.`
                      : "Related phrases, separated by commas. Each is checked against the text and listed in the structured data, like the primary keyword."
                  }
                >
                  <textarea
                    id="blog-secondary-keywords"
                    rows={2}
                    className={TEXTAREA}
                    value={draft.secondaryKeywords.join(",")}
                    placeholder="e.g. local seo checklist, google business profile"
                    onChange={(e) => set("secondaryKeywords", splitKeywords(e.target.value))}
                    aria-describedby="blog-secondary-keywords-hint"
                  />
                </Field>
                {keywords.secondary.length > 0 ? <SecondaryKeywordChecks report={keywords} /> : null}

                <Field
                  id="blog-breadcrumb"
                  label="Breadcrumb label (optional)"
                  hint="A shorter name for the last step of the trail above the title (Home / Blog / category / this post). Empty uses the title."
                >
                  <Input
                    id="blog-breadcrumb"
                    value={draft.breadcrumbLabel}
                    maxLength={SEARCH_LIMITS.breadcrumb}
                    placeholder={draft.title.trim() || "Same as the title"}
                    onChange={(e) => set("breadcrumbLabel", e.target.value)}
                    aria-describedby="blog-breadcrumb-hint"
                  />
                </Field>
              </div>
            </AdminSection>

            {post ? (
              <AdminSection
                id="post-danger"
                tone="danger"
                title={live ? "Unpublish" : "Delete post"}
                description={
                  live
                    ? `Takes the post off the blog until you publish it again. Its address stays ${prefix}${saved.slug}. A published post must be unpublished before it can be deleted.`
                    : "Deletes the post for good. This cannot be undone."
                }
              >
                {live ? (
                  <Button type="button" variant="outline" disabled={pending || discarding} onClick={() => setConfirming("unpublish")}>
                    {pending && running === "unpublish" ? <Spinner /> : null}
                    Unpublish
                  </Button>
                ) : (
                  <Button type="button" variant="destructive" disabled={pending || discarding} onClick={() => setConfirming("delete")}>
                    {pending && running === "delete" ? <Spinner /> : <Trash2 aria-hidden="true" />}
                    Delete post
                  </Button>
                )}
              </AdminSection>
            ) : null}
          </aside>
        </div>
      </Tabs>

      <ConfirmDialog
        open={confirming === "publish"}
        onOpenChange={(open) => setConfirming(open ? "publish" : null)}
        title="Publish this post?"
        description={`It goes live on the blog at once, at ${prefix}${address || "…"}, and that address cannot change afterwards.`}
        confirmLabel="Publish"
        pending={pending && running === "publish"}
        onConfirm={() => save("publish")}
      />
      <ConfirmDialog
        open={confirming === "unpublish"}
        onOpenChange={(open) => setConfirming(open ? "unpublish" : null)}
        title="Unpublish this post?"
        description={`It disappears from the blog until you publish it again.${unsaved ? " Your unsaved changes are saved with it, as part of the draft." : ""}`}
        confirmLabel="Unpublish"
        tone="danger"
        pending={pending && running === "unpublish"}
        onConfirm={() => save("unpublish")}
      />
      <ConfirmDialog
        open={confirming === "delete"}
        onOpenChange={(open) => setConfirming(open ? "delete" : null)}
        title="Delete this post?"
        description={`This cannot be undone.${unsaved ? " Your unsaved changes are discarded too." : ""}`}
        confirmLabel="Delete post"
        tone="danger"
        pending={pending && running === "delete"}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={confirming === "discard"}
        onOpenChange={(open) => setConfirming(open ? "discard" : null)}
        title="Discard your changes?"
        description="Your unsaved changes are lost, and the latest saved version of the post is loaded."
        confirmLabel="Discard and reload"
        tone="danger"
        onConfirm={() => {
          setConfirming(null);
          setDiscarding(true);
        }}
      />
    </AdminPage>
  );
}

function Spinner() {
  return <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />;
}

/** Whether the copy on screen is saved. Never "saved" before the server has said so. */
function SaveState({
  pending,
  running,
  creating,
  failure,
  unsaved,
  isNew,
  uploading,
}: {
  pending: boolean;
  running: Action | null;
  creating: boolean;
  failure: Failure | null;
  unsaved: boolean;
  isNew: boolean;
  /** A picture is still on its way to storage. */
  uploading: boolean;
}) {
  let content: ReactNode;
  if (pending && running) {
    content = (
      <>
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        <span className="truncate">{creating ? "Creating the post…" : RUNNING[running]}</span>
      </>
    );
  } else if (uploading) {
    content = (
      <>
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        <span className="truncate">Uploading picture…</span>
      </>
    );
  } else if (failure) {
    content = (
      <>
        <XCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />
        <span className="truncate font-medium text-danger">{FAILED[failure.action]}</span>
      </>
    );
  } else if (unsaved) {
    content = (
      <>
        <span className="size-2 shrink-0 rounded-full bg-warning" aria-hidden="true" />
        <span className="truncate font-medium">Unsaved changes</span>
      </>
    );
  } else if (isNew) {
    content = (
      <>
        <CircleDashed className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate text-muted-foreground">Not saved yet</span>
      </>
    );
  } else {
    content = (
      <>
        <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
        <span className="truncate text-muted-foreground">All changes saved</span>
      </>
    );
  }
  return (
    <p role="status" aria-live="polite" className="flex min-w-0 items-center gap-1.5 text-sm">
      {content}
    </p>
  );
}

/**
 * Why the last action failed, kept on screen (the toast goes away). A version
 * conflict gets a way forward: compare with the stored post in a new tab, or
 * drop these edits and load it.
 */
function FailureNotice({
  failure,
  postId,
  onDiscard,
  onDismiss,
}: {
  failure: Failure;
  postId: string | null;
  onDiscard: () => void;
  onDismiss: () => void;
}) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm">
      <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium text-foreground">{FAILED[failure.action]}</p>
        <p className="text-foreground/80 wrap-anywhere">{failure.message}</p>
        {failure.conflict && postId ? (
          <>
            <p className="text-foreground/80">
              Your edits are still on this screen. Open the latest version to compare, then load it and make your change again.
            </p>
            <div className="flex flex-wrap gap-2 pt-1.5">
              <Button variant="outline" size="sm" asChild>
                <a href={`/admin/blog/${postId}`} target="_blank" rel="noopener noreferrer">
                  Open the latest version
                  <ExternalLink aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={onDiscard}>
                <RotateCw aria-hidden="true" />
                Discard my changes and reload
              </Button>
            </div>
          </>
        ) : null}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={onDismiss} aria-label="Dismiss this message" className="-mr-1 -mt-0.5 shrink-0">
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

/** A labelled field: label (and counter) above, the control, then one line of help (id `${id}-hint`). */
function Field({
  id,
  label,
  hint,
  counter,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  counter?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {counter}
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Counter({ value, limit }: { value: number; limit: number }) {
  return (
    <span className={cn("text-xs tabular-nums", value > limit ? "font-medium text-warning" : "text-muted-foreground")}>
      {formatNumber(value, "en")} / {formatNumber(limit, "en")}
    </span>
  );
}

/**
 * The post as a search result, roughly as Google lays one out: what the SEO
 * title and description fields produce, before saving. Cut where results
 * usually cut them.
 */
function SearchPreview({ title, address, description, prefix = "/blog/" }: { title: string; address: string; description: string; prefix?: string }) {
  const host = new URL(siteUrl()).hostname;
  const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text);
  return (
    <figure className="rounded-lg border bg-muted/30 p-3" aria-label="Search result preview">
      <figcaption className="text-xs font-medium text-muted-foreground">Search result preview</figcaption>
      <p className="mt-2 truncate text-xs text-muted-foreground">
        {host} › {prefix.split("/").filter(Boolean).join(" › ")} › {address || "…"}
      </p>
      <p className="mt-0.5 text-base leading-snug font-medium text-[#1a0dab] wrap-anywhere dark:text-[#8ab4f8]">
        {cut(title, SEO_TITLE_TARGET + 5)}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground wrap-anywhere">
        {description.trim() ? cut(description.trim(), DESCRIPTION_TARGET) : "No description yet - search engines will pick a line from the text."}
      </p>
    </figure>
  );
}

/** One line of a keyword check: found, or not yet. */
function Check({ found, children }: { found: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      {found ? (
        <CheckCircle2 className="mt-px size-3.5 shrink-0 text-success" aria-hidden="true" />
      ) : (
        <CircleDashed className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span className={cn("min-w-0 wrap-anywhere", !found && "text-muted-foreground")}>{children}</span>
      <span className="sr-only">{found ? "(found)" : "(not found)"}</span>
    </li>
  );
}

/**
 * Where the primary keyword appears, in the places readers and search engines
 * look first (lib/blog/keywords.ts). Guidance only; nothing is added to the page.
 */
function PrimaryKeywordChecks({ keyword, report }: { keyword: string; report: KeywordReport }) {
  const found = report.primary.filter((check) => check.found).length;
  return (
    <div className="rounded-lg border p-3 text-xs" role="group" aria-labelledby="blog-primary-checks">
      <p id="blog-primary-checks" className="font-medium wrap-anywhere">
        “{keyword}”: in {found} of {report.primary.length} places
      </p>
      <ul className="mt-2 grid gap-1">
        {report.primary.map((check) => (
          <Check key={check.id} found={check.found}>
            {check.label}
          </Check>
        ))}
      </ul>
      <p className="mt-2 text-muted-foreground">
        {report.primaryUses === 0
          ? "Not used in the text yet."
          : `Used ${formatNumber(report.primaryUses, "en")} ${report.primaryUses === 1 ? "time" : "times"} in the text. Write it where it reads naturally; repeating it does not help.`}
      </p>
    </div>
  );
}

/** Which secondary keywords the text already uses. */
function SecondaryKeywordChecks({ report }: { report: KeywordReport }) {
  const used = report.secondary.filter((entry) => entry.found).length;
  return (
    <div className="rounded-lg border p-3 text-xs" role="group" aria-labelledby="blog-secondary-checks">
      <p id="blog-secondary-checks" className="font-medium">
        {used} of {report.secondary.length} used in the text
      </p>
      <ul className="mt-2 grid gap-1">
        {report.secondary.map((entry) => (
          <Check key={entry.keyword} found={entry.found}>
            {entry.keyword}
          </Check>
        ))}
      </ul>
    </div>
  );
}

function RowCount({ count, noun }: { count: number; noun: string }) {
  return (
    <span className="text-sm tabular-nums text-muted-foreground">
      {count === 0 ? "None" : `${formatNumber(count, "en")} ${count === 1 ? noun : `${noun}s`}`}
    </span>
  );
}

/**
 * FAQ rows: a question, and an answer in the text editor's compact form.
 *
 * Each row has a key of its own, kept here beside the rows rather than in
 * them, so it never reaches the saved post. The array index was the key while
 * answers were textareas; an answer is an editor now, with its own undo
 * history, and with index keys removing question 2 handed its editor to
 * question 3's answer - Undo there brought the removed answer back, under the
 * wrong question.
 */
function FaqRows({ faqs, onChange }: { faqs: BlogPostInput["faqs"]; onChange: (faqs: BlogPostInput["faqs"]) => void }) {
  const [rows, setRows] = useState(() => ({ keys: faqs.map((_, index) => index), next: faqs.length }));
  const full = faqs.length >= LIMITS.rows;
  // Rows come and go only through the buttons below; were anything else to change their number, the index is the fallback.
  const keyOf = (index: number) => (rows.keys.length === faqs.length ? `row-${rows.keys[index]}` : `index-${index}`);

  function add() {
    onChange([...faqs, { question: "", answer: "" }]);
    setRows(({ keys, next }) => ({ keys: [...keys, next], next: next + 1 }));
  }

  function remove(index: number) {
    onChange(faqs.filter((_, i) => i !== index));
    setRows(({ keys, next }) => ({ keys: keys.filter((_, i) => i !== index), next }));
  }

  return (
    <div className="space-y-4">
      {faqs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No questions. Add one if readers keep asking the same thing.</p>
      ) : (
        <ol className="divide-y">
          {faqs.map((faq, index) => {
            // An emptied editor still holds "<p></p>": what counts is whether the answer has words.
            const half = Boolean(faq.question.trim()) !== hasText(faq.answer);
            /*
              Counted as the server counts it: the answer as it would be
              stored. The editor writes <br> where the sanitiser keeps
              <br />, so the editor's own string was short of what was stored,
              and an answer let through at the limit came back over it. Without
              the site's hosts, previewHtml marks a link to the site's own page
              as external (longer), so this can only warn early, never late.
            */
            const answerLength = previewHtml(faq.answer).length;
            const tooLong = answerLength > FAQ_ANSWER_LIMIT;
            return (
              <li key={keyOf(index)} className="space-y-2 py-4 first:pt-0">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`faq-question-${index}`} className="text-muted-foreground">
                    Question {index + 1}
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove question ${index + 1}`}
                    onClick={() => remove(index)}
                    className="text-muted-foreground hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <Input
                  id={`faq-question-${index}`}
                  placeholder="Question"
                  value={faq.question}
                  maxLength={LIMITS.question}
                  onChange={(e) => onChange(faqs.map((f, i) => (i === index ? { ...f, question: e.target.value } : f)))}
                />
                {/*
                  Seen, not read out: the editor already carries the name
                  "Answer N", and a label element cannot point at a
                  contenteditable the way it points at the question's input.
                */}
                <p className="pt-2 text-sm leading-none font-medium text-muted-foreground" aria-hidden="true">
                  Answer {index + 1}
                </p>
                <RichTextEditor
                  toolbar="compact"
                  ariaLabel={`Answer ${index + 1}`}
                  value={faq.answer}
                  onChange={(answer) => onChange(faqs.map((f, i) => (i === index ? { ...f, answer } : f)))}
                />
                {half ? <p className="text-xs text-warning">Needs both a question and an answer - or remove it.</p> : null}
                {/*
                  The answer is HTML, so there is no maxLength to stop typing
                  at the limit: this says so before the server refuses the
                  save (lib/admin/blog.ts), rather than the end being cut off.
                */}
                {tooLong ? (
                  <p className="text-xs text-warning">
                    Too long to save: {formatNumber(answerLength, "en")} of {formatNumber(FAQ_ANSWER_LIMIT, "en")} characters,
                    formatting included. Shorten it or split it into two questions.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={full} onClick={add}>
          <Plus aria-hidden="true" />
          Add question
        </Button>
        {full ? <p className="text-xs text-muted-foreground">A post keeps up to {LIMITS.rows} questions.</p> : null}
      </div>
    </div>
  );
}

function SourceRows({
  sources,
  onChange,
}: {
  sources: BlogPostInput["sources"];
  onChange: (sources: BlogPostInput["sources"]) => void;
}) {
  const full = sources.length >= LIMITS.rows;
  return (
    <div className="space-y-4">
      {sources.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sources. Add the pages that back the post&apos;s claims.</p>
      ) : (
        <ol className="space-y-3">
          {sources.map((source, index) => {
            const filled = Boolean(source.label.trim() || source.url.trim());
            const badUrl = filled && !/^https?:\/\/\S/i.test(source.url.trim());
            return (
              <li key={index} className="space-y-1">
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                  <Input
                    aria-label={`Source ${index + 1} name`}
                    placeholder="Name, e.g. Google Search Central"
                    value={source.label}
                    maxLength={LIMITS.sourceLabel}
                    onChange={(e) => onChange(sources.map((s, i) => (i === index ? { ...s, label: e.target.value } : s)))}
                  />
                  <Input
                    aria-label={`Source ${index + 1} address`}
                    placeholder="https://…"
                    value={source.url}
                    inputMode="url"
                    aria-invalid={badUrl || undefined}
                    onChange={(e) => onChange(sources.map((s, i) => (i === index ? { ...s, url: e.target.value } : s)))}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove source ${index + 1}`}
                    onClick={() => onChange(sources.filter((_, i) => i !== index))}
                    className="justify-self-end text-muted-foreground hover:text-danger"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                {badUrl ? <p className="text-xs text-warning">Needs a full address starting with https://</p> : null}
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={full} onClick={() => onChange([...sources, { label: "", url: "" }])}>
          <Plus aria-hidden="true" />
          Add source
        </Button>
        {full ? <p className="text-xs text-muted-foreground">A post keeps up to {LIMITS.rows} sources.</p> : null}
      </div>
    </div>
  );
}

/**
 * The post's featured image (client, 2026-11-07: "a new section below
 * Sources"): upload one from the computer or choose one of the blog's
 * pictures (the same library and language choice as the picture button in
 * the text), see it as the cover, describe it, replace or remove it.
 *
 * Nothing changes until a picture has arrived and been chosen: a failed
 * upload leaves the image there was, saved or not. Removing it shows the
 * drawn cover again. Like every other field, it is saved with the post.
 */
function FeaturedImageField({
  value,
  saved,
  locale,
  onChange,
  onUpload,
  preview,
}: {
  value: BlogFeaturedImage | null;
  /** The one stored with the post, to say when the one on screen is not saved yet. */
  saved: BlogFeaturedImage | null;
  locale: Locale;
  onChange: (image: BlogFeaturedImage | null) => void;
  /** Stores a file and returns its address, or null after saying why not. */
  onUpload: (file: File) => Promise<string | null>;
  /** The post as the blog would show it, for the drawn cover. */
  preview: BlogPost;
}) {
  const [picking, setPicking] = useState(false);
  const [images, setImages] = useState<PickerImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const changed = (value?.url ?? "") !== (saved?.url ?? "") || (value?.alt ?? "") !== (saved?.alt ?? "");

  async function search(term: string, scope?: string) {
    const request = ++latest.current;
    setLoading(true);
    try {
      const found = await listBlogImagesForPicker(term, scope);
      if (request === latest.current) setImages(found);
    } catch (error) {
      console.error("[admin/blog] listing pictures failed", error);
      if (request === latest.current) toast.error("The pictures could not be listed. Try again.");
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const url = await onUpload(file);
      // The description stays: it was written for the post, and the new picture usually shows the same thing.
      if (url) onChange({ url, alt: value?.alt ?? "" });
    } finally {
      setUploading(false);
    }
  }

  if (picking) {
    return (
      <ImagePicker
        className="my-0"
        images={images}
        loading={loading}
        selected={value?.url ?? null}
        alt={value?.alt ?? null}
        scopes={pictureScopes(locale)}
        onSearch={search}
        onUpload={onUpload}
        onInsert={(url, alt) => {
          onChange({ url, alt });
          setPicking(false);
        }}
        onRemove={
          value
            ? () => {
                onChange(null);
                setPicking(false);
              }
            : undefined
        }
        onClose={() => setPicking(false)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative mx-auto max-w-xl overflow-hidden rounded-xl border bg-muted">
        {value ? (
          /* As the post's cover is shown: the same shape, cropped to fill it (components/blog-cover.tsx). */
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value.url} alt={value.alt} className="aspect-[100/56] w-full object-cover" />
        ) : (
          <PostCover slug={preview.slug} title={preview.title} category={preview.category} className="aspect-[100/56] w-full" />
        )}
        {uploading ? (
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/70 text-sm font-medium" role="status">
            <Spinner />
            Uploading…
          </div>
        ) : null}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {value ? "Shown cropped to this shape on the cards and at the top of the post." : "No featured image: the post shows this drawn cover."}
      </p>

      {value ? (
        <Field
          id="blog-featured-alt"
          label="Description (alt text)"
          hint="What the picture shows, for screen readers and search engines. Leave it empty if it adds nothing to the title."
          counter={value.alt.length > ALT_MAX - 60 ? <Counter value={value.alt.length} limit={ALT_MAX} /> : null}
        >
          <Input
            id="blog-featured-alt"
            value={value.alt}
            maxLength={ALT_MAX}
            onChange={(e) => onChange({ ...value, alt: e.target.value })}
            aria-describedby="blog-featured-alt-hint"
          />
        </Field>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? <Spinner /> : <Upload aria-hidden="true" />}
          {value ? "Upload a new one" : "Upload from computer"}
        </Button>
        <Button type="button" variant="outline" disabled={uploading} onClick={() => setPicking(true)}>
          <ImageIcon aria-hidden="true" />
          {value ? "Replace from library" : "Choose from library"}
        </Button>
        {value ? (
          <Button type="button" variant="ghost" disabled={uploading} onClick={() => onChange(null)} className="text-muted-foreground hover:text-danger">
            <Trash2 aria-hidden="true" />
            Remove
          </Button>
        ) : null}
        {changed && !uploading ? (
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full bg-warning" aria-hidden="true" />
            Not saved yet
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => onChange(saved)}>
              Undo
            </button>
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 8 MB. Wide pictures work best (about 1600 × 900 pixels).</p>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, or picking the same file twice fires no change event.
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
