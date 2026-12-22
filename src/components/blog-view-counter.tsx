"use client";

import { useEffect, useRef } from "react";

import { countBlogView } from "@/lib/blog/view-actions";

/**
 * Asks the server to count this post's view once the page is open in a
 * browser (lib/blog/views.ts): the page itself stays the same for every
 * reader, and crawlers that run no script are never counted. Shows nothing.
 */
export function BlogViewCounter({ postId }: { postId: string }) {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    countBlogView(postId).catch(() => {
      // Not counted; nothing to tell the reader.
    });
  }, [postId]);
  return null;
}
