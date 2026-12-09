"use server";

import { postEngageCopy, postEngageProps } from "@/components/network/post-engage";
import type { CommentItem } from "@/components/network/comments";
import { LOCALES, type Locale } from "@/lib/i18n/config";

import { DISCUSSION_COMMENTS } from "./engage-config";
import { postExtras } from "./engage-data";
import { getPost } from "./feed";
import { loadViewer } from "./viewer";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A post's discussion as the feed card shows it in place (Daniel,
 * 2026-12-08: "When I click comment from home network feed is better to stay
 * on the home page"): the same comments as the /post/<id> page, with the
 * viewer's marks, worded in the page's language. Public, like the page.
 */
export async function postThreadAction(postId: string, locale: string): Promise<{ ok: true; comments: CommentItem[] } | { ok: false; error: "not_found" }> {
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const lang: Locale = (LOCALES as readonly string[]).includes(locale) ? (locale as Locale) : "en";
  const post = await getPost(postId);
  if (!post) return { ok: false, error: "not_found" };
  const viewer = await loadViewer();
  const extras = await postExtras([post], viewer, { commentsPerPost: DISCUSSION_COMMENTS });
  return { ok: true, comments: postEngageProps(post, extras, lang, new Date(), postEngageCopy(lang)).comments };
}
