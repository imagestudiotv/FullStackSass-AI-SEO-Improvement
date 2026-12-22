"use server";

import { headers } from "next/headers";

import { clientAddress, visitorIdentity } from "@/lib/visitor-key";

import { recordBlogView } from "./views";

/**
 * Counts a blog post's view once the page is open in a browser
 * (components/blog-view-counter.tsx; the rules are lib/blog/views.ts).
 * Robots, unpublished posts and a visitor already counted today are not
 * counted. Never fails the page.
 */
export async function countBlogView(postId: string): Promise<void> {
  if (typeof postId !== "string") return;
  try {
    const request = await headers();
    // A prefetch or a link preview is not a reader.
    const purpose = `${request.get("sec-purpose") ?? ""} ${request.get("purpose") ?? ""}`.toLowerCase();
    if (purpose.includes("prefetch") || purpose.includes("preview")) return;
    await recordBlogView({ postId, visitor: visitorIdentity(clientAddress(request)), userAgent: request.get("user-agent") });
  } catch (error) {
    console.error("[blog] counting a view failed", error);
  }
}
