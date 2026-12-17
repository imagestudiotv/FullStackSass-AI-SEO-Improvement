"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findTopPost, setTopPosts } from "@/lib/admin/growth-club-top-posts";
import type { TopPostRow } from "@/lib/club/top-posts";

const FAILED = "The server did not finish this. Try again.";

/** The list with one post moved up (-1) or down (1). */
export function moved(posts: TopPostRow[], index: number, by: -1 | 1): TopPostRow[] {
  const to = index + by;
  if (to < 0 || to >= posts.length) return posts;
  const next = [...posts];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Admin -> Growth Club, "Top posts": add from the newest posts or by link, order, take away, save. */
export function TopPostsEditor({ chosen, candidates, max }: { chosen: TopPostRow[]; candidates: TopPostRow[]; max: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [posts, setPosts] = useState(chosen);
  const [link, setLink] = useState("");
  const full = posts.length >= max;
  const changed = posts.map((post) => post.id).join() !== chosen.map((post) => post.id).join();
  const add = (post: TopPostRow) => {
    if (posts.some((item) => item.id === post.id)) return toast.error("This post is already in the list");
    if (full) return toast.error(`At most ${max} posts`);
    setPosts([...posts, post]);
  };
  const open = candidates.filter((post) => !posts.some((item) => item.id === post.id));
  return (
    <div className="space-y-4">
      {posts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No post chosen: the feed is in its usual order.</p>
      ) : (
        <ol className="divide-y">
          {posts.map((post, index) => (
            <li key={post.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-medium">
                  {index + 1}. {post.businessName}
                </span>{" "}
                <span className="text-muted-foreground">@{post.handle}</span>
                {post.shown ? null : <span className="text-destructive"> · deleted, removed or hidden, so not shown</span>}
                <a className="block break-words text-muted-foreground underline-offset-2 hover:underline" href={`/post/${post.id}`} target="_blank" rel="noopener">
                  {post.text || "Photo or video without text"}
                </a>
              </span>
              <span className="flex gap-1">
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move ${index + 1} up`} disabled={pending || index === 0} onClick={() => setPosts(moved(posts, index, -1))}>
                  <ArrowUp />
                </Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Move ${index + 1} down`} disabled={pending || index === posts.length - 1} onClick={() => setPosts(moved(posts, index, 1))}>
                  <ArrowDown />
                </Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Take ${index + 1} away`} disabled={pending} onClick={() => setPosts(posts.filter((item) => item.id !== post.id))}>
                  <X />
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-8 w-full max-w-md rounded-md border bg-background px-2 text-sm"
          aria-label="Add one of the newest posts"
          value=""
          disabled={pending || full}
          onChange={(event) => {
            const post = open.find((item) => item.id === event.target.value);
            if (post) add(post);
          }}
        >
          <option value="">Add one of the newest posts</option>
          {open.map((post) => (
            <option key={post.id} value={post.id}>
              {post.businessName}: {post.text.slice(0, 70) || "Photo or video without text"}
            </option>
          ))}
        </select>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            start(async () => {
              const result = await findTopPost(link).catch(() => null);
              if (!result?.ok) return void toast.error(result && !result.ok ? result.error : FAILED);
              add(result.data);
              setLink("");
            });
          }}
        >
          <Input className="h-8 w-72" value={link} onChange={(event) => setLink(event.target.value)} placeholder="Or paste a post's link" aria-label="A post's link" required />
          <Button type="submit" size="sm" variant="outline" disabled={pending || full}>
            Add
          </Button>
        </form>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending || !changed}
          onClick={() =>
            start(async () => {
              const result = await setTopPosts(posts.map((post) => post.id)).catch(() => null);
              if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
              else toast.success(result.data.count ? `${result.data.count} top posts saved` : "Top posts taken away");
              router.refresh();
            })
          }
        >
          Save
        </Button>
        {changed ? (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setPosts(chosen)}>
            Undo changes
          </Button>
        ) : null}
      </div>
    </div>
  );
}
