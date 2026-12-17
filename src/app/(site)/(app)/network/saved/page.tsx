import type { Metadata } from "next";

import { SavedView } from "@/components/network/saved-page";
import { requireSession } from "@/lib/auth-guard";
import { loadSaved } from "@/lib/club/engage-pages";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import { resolveAppLocale } from "@/lib/i18n/app-locale";

/** /network/saved - the member's saved posts and profiles (docs/network.md, "Wave 2"). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Saved | RepGet Network" };

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function NetworkSavedPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search, viewer] = await Promise.all([resolveAppLocale(session.user.id), searchParams, loadViewer()]);
  const tab = search.tab === "profiles" ? "profiles" : "posts";
  const data = await loadSaved(session.user.id, tab, viewer);
  const marks = await viewerMarks(viewer, { postIds: data.posts.map((post) => post.id), profileIds: data.posts.map((post) => post.author.id) });
  return (
    <SavedView
      locale={locale}
      tab={tab}
      posts={data.posts}
      profiles={data.profiles}
      extras={data.extras}
      ownProfileIds={[...marks.own]}
      manageProfileIds={[...marks.manage]}
      upvotedIds={[...marks.upvotedPosts]}
      followingIds={[...marks.following]}
    />
  );
}
