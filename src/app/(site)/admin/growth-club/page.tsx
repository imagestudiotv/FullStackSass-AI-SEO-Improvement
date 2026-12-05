import type { Metadata } from "next";
import Link from "next/link";

import { getGrowthClubAdmin } from "@/lib/admin/growth-club";
import { getReportedComments } from "@/lib/admin/growth-club-comments";
import { formatDate } from "@/lib/i18n/format";

import { AdminPage, AdminPageHeader, AdminSection } from "../_ui/page";
import { CommentRemoveButton } from "./comment-controls";
import { BackfillButton, NofollowSwitch, PostRemoveButton } from "./controls";
import { ReportedFeedbackSection } from "./feedback-section";
// The paid side (docs/network.md "Monetisation").
import { PaySections } from "./pay-sections";
// The growth gap build: the weekly editorial award.
import { AwardSection } from "./award-section";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Growth Club" };

const when = (value: Date | null) => (value ? formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "-");

/**
 * Admin -> Growth Club: the Network (docs/network.md) - the force-nofollow
 * switch, the profiles' link states, reported posts and messages, and the
 * button that creates the existing websites' profiles (lib/admin/growth-club.ts).
 */
export default async function GrowthClubAdminPage() {
  const [data, reportedComments] = await Promise.all([getGrowthClubAdmin(), getReportedComments()]);
  const changed = data.updatedAt ? `Last changed by ${data.updatedBy ?? "an administrator"} on ${when(data.updatedAt)} UTC.` : "Never switched on.";
  return (
    <AdminPage width="default">
      <AdminPageHeader
        title="Growth Club (Network)"
        description="The public Network at /network: one profile per website at /@handle, posts, upvotes and messages. Profiles are business information only."
      />
      <NofollowSwitch enabled={data.forceNofollow} changed={changed} />
      <AdminSection title="Profiles" description={`${data.counts.total} profiles, ${data.counts.visible} visible; ${data.counts.dofollow} dofollow (${data.counts.paid} by plan, ${data.counts.badge} by badge). ${data.counts.notEmailed} workspace profiles not yet told by email.`}>
        <div className="flex flex-wrap items-center gap-3">
          <BackfillButton />
          <Link className="text-sm text-primary underline underline-offset-2" href="/network/explore">
            Open the directory
          </Link>
        </div>
      </AdminSection>
      <PaySections />
      <AwardSection />
      <AdminSection title="Reported posts" description="Posts stay live when reported; remove one here (it can be restored).">
        {data.reportedPosts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reported posts.</p>
        ) : (
          <ul className="divide-y">
            {data.reportedPosts.map((post) => (
              <li key={post.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {post.businessName} <span className="text-muted-foreground">@{post.handle}</span> · {post.reportCount} report{post.reportCount === 1 ? "" : "s"} · {when(post.reportedAt)}
                    {post.removedAt ? ` · removed by ${post.removedBy ?? "an administrator"}` : ""}
                  </p>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{post.body.slice(0, 600)}</p>
                  {post.linkUrl ? <p className="text-xs break-all text-muted-foreground">{post.linkUrl}</p> : null}
                </div>
                <PostRemoveButton postId={post.id} removed={post.removedAt !== null} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      {/* Network wave 2: reported comments. */}
      <AdminSection title="Reported comments" description="Comments stay live when reported; remove one here (it can be restored).">
        {reportedComments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reported comments.</p>
        ) : (
          <ul className="divide-y">
            {reportedComments.map((comment) => (
              <li key={comment.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {comment.businessName} <span className="text-muted-foreground">@{comment.handle}</span> · {comment.reportCount} report{comment.reportCount === 1 ? "" : "s"} · {when(comment.reportedAt)}
                    {comment.removedAt ? " · removed" : ""}
                  </p>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{comment.body.slice(0, 600)}</p>
                </div>
                <CommentRemoveButton commentId={comment.id} removed={comment.removedAt !== null} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      {/* The profile's Feedback tab: reported feedback. */}
      <ReportedFeedbackSection />
      <AdminSection title="Reported messages" description="Reported by their recipient. Read them to decide whether to warn or remove the sender's profile.">
        {data.reportedMessages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reported messages.</p>
        ) : (
          <ul className="divide-y">
            {data.reportedMessages.map((message) => (
              <li key={message.id} className="space-y-1 py-3">
                <p className="text-sm font-medium">
                  From {message.senderName} <span className="text-muted-foreground">@{message.senderHandle}</span> · reported {when(message.reportedAt)}
                </p>
                <p className="text-sm whitespace-pre-line text-muted-foreground">{message.body.slice(0, 600)}</p>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Newest posts" description="Every post goes live at once; remove one that breaks the rules.">
        {data.recentPosts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No posts yet.</p>
        ) : (
          <ul className="divide-y">
            {data.recentPosts.map((post) => (
              <li key={post.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {post.businessName} <span className="text-muted-foreground">@{post.handle}</span> · {when(post.createdAt)}
                    {post.removedAt ? " · removed" : ""}
                  </p>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{post.body.slice(0, 300)}</p>
                </div>
                <PostRemoveButton postId={post.id} removed={post.removedAt !== null} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </AdminPage>
  );
}
