import { PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { getBlogRewriteAdmin } from "@/lib/admin/blog-rewrite";
import type { BatchItemStatus, BatchState } from "@/lib/blog/rewrite/store";
import { formatDate } from "@/lib/i18n/format";

import { AdminPage, AdminPageHeader, AdminSection } from "../../_ui/page";
import { AdminEmpty } from "../../_ui/states";
import { AdminStatus, type StatusTone } from "../../_ui/status";
import { QualityBadge } from "../quality-badge";
import { BatchControls, RewriteActions, RewritePicker } from "./rewrite-controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rewrite posts" };

const ITEM_STATUS: Record<BatchItemStatus, { tone: StatusTone; label: string }> = {
  queued: { tone: "pending", label: "Waiting" },
  writing: { tone: "info", label: "Writing" },
  done: { tone: "success", label: "Rewritten" },
  failed: { tone: "danger", label: "Failed" },
  skipped: { tone: "neutral", label: "Skipped" },
};

const STATE: Record<string, { tone: StatusTone; label: string }> = {
  pending: { tone: "warning", label: "Waiting for you" },
  applied: { tone: "success", label: "Applied" },
  discarded: { tone: "neutral", label: "Discarded" },
  restored: { tone: "neutral", label: "Old text restored" },
};

const when = (date: Date | string) => formatDate(new Date(date), "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function BatchProgress({ batch }: { batch: BatchState }) {
  const running = batch.status === "running";
  const items = batch.detail.items;
  const finished = items.filter((item) => item.status === "done" || item.status === "failed" || item.status === "skipped").length;
  return (
    <AdminSection
      id="batch"
      title={running ? "Rewriting now" : "Last batch"}
      description={
        <>
          Started {when(batch.startedAt)} by {batch.detail.requestedBy || "an administrator"}
          {batch.detail.publishWhenPasses ? ", publishing English rewrites that pass the check" : ", every rewrite waiting for you"}.{" "}
          <span className="tabular-nums">
            {finished} of {items.length} done · AI cost ${batch.spentUsd.toFixed(2)} of the ${batch.detail.costCapUsd.toFixed(2)} cap
          </span>
          {batch.error ? <span className="block text-danger">{batch.error}</span> : null}
        </>
      }
      actions={<BatchControls batchId={batch.id} running={running} />}
      bodyClassName="p-0"
    >
      <ul className="divide-y">
        {items.map((item) => {
          const status = ITEM_STATUS[item.status] ?? ITEM_STATUS.queued;
          return (
            <li key={item.postId} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <Link href={`/admin/blog/${item.postId}`} className="font-medium underline-offset-4 wrap-anywhere hover:underline" lang={item.locale === "en" ? undefined : item.locale}>
                  {item.title}
                </Link>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {[
                    item.locale.toUpperCase(),
                    item.impressions ? `${item.impressions.toLocaleString("en-US")} impressions` : null,
                    item.costUsd ? `AI cost $${item.costUsd.toFixed(2)}` : null,
                    item.status === "done" ? (item.applied ? "applied" : item.passed ? "check passed, waiting for you" : "check failed, waiting for you") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {item.error ? <span className="block text-xs text-danger">{item.error}</span> : null}
              </span>
              {item.rewriteId ? (
                <Link href={`/admin/blog/rewrite/${item.rewriteId}`} className="text-xs font-medium underline-offset-4 hover:underline">
                  Preview
                </Link>
              ) : null}
              <AdminStatus tone={status.tone} label={status.label} />
            </li>
          );
        })}
      </ul>
    </AdminSection>
  );
}

/**
 * Admin -> Blog -> Rewrite posts (Daniel, 2026-12-12): the blog's posts that
 * Google shows (impressions from Search Console, or a pasted export), up to
 * 40 chosen and rewritten by the new blog writer one at a time, each kept at
 * its address, language, publish date and translations. Each rewrite waits
 * here to be applied (or goes live when it passed and the batch said so) and
 * can be restored in one click. lib/blog/rewrite, inngest/functions/blog-rewrite.ts.
 */
export default async function BlogRewritePage() {
  const data = await getBlogRewriteAdmin();
  const running = data.batch?.status === "running";

  return (
    <AdminPage width="default">
      <AdminPageHeader
        back={{ href: "/admin/blog", label: "Blog" }}
        title="Rewrite posts that get Google impressions"
        description="Choose posts Google already shows and rewrite them with the new blog writer: shorter where the topic allows, the answer first, and checked before they are saved. Each post keeps its address, language, publish date and translations, and its old text is kept so you can restore it."
      />

      {data.batch ? <BatchProgress batch={data.batch} /> : null}

      <AdminSection title="Choose posts" description={`Up to ${data.limits.maxPosts} at a time, most impressions first. Nothing is rewritten until you start it.`}>
        <RewritePicker candidates={data.candidates} searchConsole={data.searchConsole} limits={data.limits} aiReady={data.aiReady} busy={running} />
      </AdminSection>

      <AdminSection title="Rewrites" description="Newest first. Read one with Preview, then apply it or discard it. An applied rewrite can be undone with Restore." bodyClassName="p-0">
        {data.rewrites.length === 0 ? (
          <AdminEmpty filtering={false} noun="rewrites" icon={PenLine} title="No rewrites yet" description="Choose posts above and start a batch." />
        ) : (
          <ul className="divide-y">
            {data.rewrites.map((rewrite) => {
              const state = STATE[rewrite.state] ?? STATE.pending;
              return (
                <li key={rewrite.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link href={`/admin/blog/rewrite/${rewrite.id}`} className="font-medium underline-offset-4 wrap-anywhere hover:underline" lang={rewrite.locale === "en" ? undefined : rewrite.locale}>
                      {rewrite.title}
                    </Link>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {rewrite.locale.toUpperCase()} · /{rewrite.slug} · {when(rewrite.at)} · AI cost ${rewrite.costUsd.toFixed(2)}
                      {rewrite.postStatus === null ? " · the post was deleted" : ""}
                    </p>
                    {rewrite.editedSince ? (
                      <p className="text-xs text-warning">
                        {rewrite.state === "pending"
                          ? "The post was edited after this was written: discard it and rewrite the post again, so those edits are not lost."
                          : "The post was edited after this was applied: restoring also undoes those edits."}
                      </p>
                    ) : null}
                    {rewrite.missingPictures.length > 0 && rewrite.state === "pending" ? (
                      <p className="text-xs text-warning">
                        {rewrite.missingPictures.length} of the post&apos;s pictures could not be carried over: applying it would lose them. Add them by hand first.
                      </p>
                    ) : null}
                    {rewrite.quality ? <QualityBadge quality={rewrite.quality} /> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminStatus tone={state.tone} label={state.label} />
                    {rewrite.postStatus !== null ? (
                      <RewriteActions rewriteId={rewrite.id} state={rewrite.state} editedSince={rewrite.editedSince} live={rewrite.postStatus === "published"} title={rewrite.title} />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>
    </AdminPage>
  );
}
