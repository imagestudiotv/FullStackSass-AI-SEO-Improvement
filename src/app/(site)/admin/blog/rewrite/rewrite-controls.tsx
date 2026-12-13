"use client";

import { Loader2, Play, RotateCcw, Square, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type ChangeEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { applyBlogRewrite, discardBlogRewrite, matchRewriteCsv, restoreBlogRewrite, startBlogRewrites, stopBlogRewrites } from "@/lib/admin/blog-rewrite";
import type { RewriteCandidate } from "@/lib/blog/rewrite/store";

import { ConfirmDialog } from "../confirm-dialog";

/**
 * Admin -> Blog -> Rewrite posts (Daniel, 2026-12-12): what the administrator
 * does on the page. Every action is a click; nothing runs by itself.
 */

const n = (value: number) => value.toLocaleString("en-US");
const usd = (value: number) => `$${value.toFixed(2)}`;
const SERVER_DOWN = "The server did not finish this. Try again.";

type Limits = { maxPosts: number; estimateUsd: number; defaultCapUsd: number; maxCapUsd: number };

const REWRITE_STATE: Record<string, string> = {
  pending: "rewrite waiting",
  applied: "rewritten",
  discarded: "rewrite discarded",
  restored: "rewrite undone",
};

/** The posts with impressions, to choose up to 40 from, and the batch's options. */
export function RewritePicker({
  candidates: initial,
  searchConsole,
  limits,
  aiReady,
  busy,
}: {
  candidates: RewriteCandidate[];
  searchConsole: { domain: string; through: string; days: number } | null;
  limits: Limits;
  aiReady: boolean;
  /** A batch is running: another cannot start. */
  busy: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [pending, start] = useTransition();
  const [candidates, setCandidates] = useState(initial);
  const [source, setSource] = useState<"search-console" | "csv">("search-console");
  const [csv, setCsv] = useState("");
  const [csvNote, setCsvNote] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [publishWhenPasses, setPublishWhenPasses] = useState(false);
  const [cap, setCap] = useState(String(limits.defaultCapUsd));
  const [confirming, setConfirming] = useState(false);

  const capUsd = Number(cap);
  const estimate = chosen.length * limits.estimateUsd;
  const full = chosen.length >= limits.maxPosts;

  function toggle(postId: string, on: boolean) {
    setChosen((current) => (on ? (current.includes(postId) || current.length >= limits.maxPosts ? current : [...current, postId]) : current.filter((idOf) => idOf !== postId)));
  }

  function chooseTop() {
    setChosen(candidates.filter((candidate) => candidate.lastRewrite?.state !== "pending").slice(0, limits.maxPosts).map((candidate) => candidate.id));
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      toast.error("That file is too big for a Search Console export (2 MB at most)");
      return;
    }
    setCsv(await file.text());
  }

  function match() {
    start(async () => {
      const result = await matchRewriteCsv(csv).catch(() => null);
      if (!result) {
        toast.error(SERVER_DOWN);
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCandidates(result.data.candidates);
      setSource("csv");
      setChosen([]);
      setCsvNote(`${n(result.data.candidates.length)} of the blog's posts matched ${n(result.data.rows)} pages in the file.`);
    });
  }

  function startBatch() {
    start(async () => {
      const impressions = Object.fromEntries(candidates.filter((candidate) => chosen.includes(candidate.id)).map((candidate) => [candidate.id, candidate.impressions]));
      const result = await startBlogRewrites({ postIds: chosen, impressions, publishWhenPasses, costCapUsd: capUsd, source }).catch(() => null);
      setConfirming(false);
      if (!result) {
        toast.error(SERVER_DOWN);
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Rewriting ${n(result.data.posts)} post${result.data.posts === 1 ? "" : "s"}. This page shows the progress.`);
      setChosen([]);
      router.refresh();
    });
  }

  const capProblem = !Number.isFinite(capUsd) || capUsd < 1 || capUsd > limits.maxCapUsd ? `Set a cap from $1 to $${limits.maxCapUsd}` : null;
  const blocked = !aiReady ? "The AI is not set up on this server (ANTHROPIC_API_KEY)." : busy ? "A batch is running. Wait for it to finish, or stop it." : null;

  return (
    <div className="space-y-5">
      <div className="space-y-2 text-sm">
        {searchConsole ? (
          <p className="text-muted-foreground">
            Impressions from Google Search Console for {searchConsole.domain}, the last {searchConsole.days} days (data through {searchConsole.through}).
            {source === "csv" ? " Showing the pasted file instead." : ""}
          </p>
        ) : (
          <p className="text-muted-foreground">
            RepGet&apos;s own site is not connected to Search Console in the app, so there are no stored impressions. Export the &ldquo;Pages&rdquo; table from
            Search Console (Performance &rarr; Pages &rarr; Export &rarr; CSV) and paste it or upload it here.
          </p>
        )}
        <details className="rounded-lg border px-3 py-2" open={!searchConsole && candidates.length === 0}>
          <summary className="cursor-pointer select-none font-medium">Use a Search Console export (CSV)</summary>
          <div className="mt-3 space-y-2">
            <label htmlFor={`${id}-csv`} className="text-sm font-medium">
              Paste the CSV
            </label>
            <Textarea
              id={`${id}-csv`}
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
              rows={5}
              placeholder={"Top pages,Clicks,Impressions,CTR,Position\nhttps://www.repget.com/blog/...,12,3400,0.35%,8.1"}
              className="font-mono text-xs"
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <Upload className="size-4" aria-hidden="true" />
                <span>Or upload the file</span>
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={readFile} />
              </label>
              <Button type="button" variant="outline" size="sm" onClick={match} disabled={pending || !csv.trim()}>
                {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                Match to posts
              </Button>
            </div>
            {csvNote ? <p className="text-xs text-muted-foreground">{csvNote}</p> : null}
            <p className="text-xs text-muted-foreground">Pages are matched by their address (/blog/&hellip; and /it/blog/&hellip; and so on). Nothing in the file is stored.</p>
          </div>
        </details>
      </div>

      {candidates.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No published post has impressions yet.</p>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-3 py-2 text-sm">
            <span className="font-medium tabular-nums">
              {n(chosen.length)} of at most {limits.maxPosts} chosen
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={chooseTop}>
              Choose the top {Math.min(limits.maxPosts, candidates.length)}
            </Button>
            {chosen.length > 0 ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setChosen([])}>
                Clear
              </Button>
            ) : null}
          </div>
          <ul className="max-h-[28rem] divide-y overflow-y-auto">
            {candidates.map((candidate) => {
              const checked = chosen.includes(candidate.id);
              return (
                <li key={candidate.id}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-muted/30">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0"
                      checked={checked}
                      disabled={!checked && full}
                      onChange={(event) => toggle(candidate.id, event.target.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium wrap-anywhere" lang={candidate.locale === "en" ? undefined : candidate.locale}>
                        {candidate.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {candidate.locale.toUpperCase()} · /{candidate.slug}
                        {candidate.lastRewrite ? ` · ${REWRITE_STATE[candidate.lastRewrite.state] ?? candidate.lastRewrite.state}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                      <span className="block font-medium text-foreground">{n(candidate.impressions)} impressions</span>
                      {n(candidate.clicks)} clicks
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={publishWhenPasses} onChange={(event) => setPublishWhenPasses(event.target.checked)} />
          <span>
            <span className="font-medium">Publish when the check passes</span>
            <span className="block text-xs text-muted-foreground">
              Off (the default): every rewrite waits here for you to read and apply. On: an English rewrite that passes the quality check replaces the live text at
              once (you can still restore the old text). Rewrites in other languages, and any that fail the check, always wait for you.
            </span>
          </span>
        </label>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-cap`} className="text-sm font-medium">
            Cost cap (USD)
          </label>
          <Input id={`${id}-cap`} type="number" inputMode="decimal" min={1} max={limits.maxCapUsd} step={1} value={cap} onChange={(event) => setCap(event.target.value)} className="h-9 w-32" />
          <p className="text-xs text-muted-foreground">
            About {usd(limits.estimateUsd)} a post at most. The batch stops before a post that could go past the cap.
            {chosen.length > 0 ? ` These ${n(chosen.length)}: up to about ${usd(estimate)}.` : ""}
          </p>
          {capProblem ? <p className="text-xs text-danger">{capProblem}</p> : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => setConfirming(true)} disabled={pending || chosen.length === 0 || Boolean(capProblem) || Boolean(blocked)}>
          <Play aria-hidden="true" />
          Rewrite {chosen.length > 0 ? n(chosen.length) : ""} post{chosen.length === 1 ? "" : "s"}
        </Button>
        {blocked ? <p className="text-sm text-muted-foreground">{blocked}</p> : null}
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Rewrite ${n(chosen.length)} post${chosen.length === 1 ? "" : "s"}?`}
        description={
          <>
            The new writer rewrites them one at a time, keeping each post&apos;s address, language, publish date and translations. Up to about {usd(estimate)}, never
            more than {Number.isFinite(capUsd) ? usd(capUsd) : "the cap"}.{" "}
            {publishWhenPasses
              ? "English rewrites that pass the check go live at once; the rest wait for you."
              : "Nothing goes live until you apply it."}
          </>
        }
        confirmLabel="Start rewriting"
        pending={pending}
        onConfirm={startBatch}
      />
    </div>
  );
}

/** The running batch's Stop button; while it runs, the page refreshes itself every 15 seconds to show the progress. */
export function BatchControls({ batchId, running }: { batchId: string; running: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => router.refresh(), 15_000);
    return () => window.clearInterval(timer);
  }, [running, router]);

  if (!running) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)} disabled={pending}>
        <Square aria-hidden="true" />
        Stop
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Stop the rewrites?"
        description="The post being written now finishes; nothing after it starts. Rewrites already written stay."
        confirmLabel="Stop"
        tone="danger"
        pending={pending}
        onConfirm={() =>
          start(async () => {
            const result = await stopBlogRewrites(batchId).catch(() => null);
            setConfirming(false);
            if (!result) toast.error(SERVER_DOWN);
            else if (!result.ok) toast.error(result.error);
            else toast.success("Stopped");
            router.refresh();
          })
        }
      />
    </>
  );
}

/** Apply, Discard (a waiting rewrite) or Restore (one that was applied), each confirmed. */
export function RewriteActions({
  rewriteId,
  state,
  editedSince,
  live,
  title,
}: {
  rewriteId: string;
  state: string;
  editedSince: boolean;
  /** The post is published: applying or restoring changes what readers see. */
  live: boolean;
  title: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<null | "apply" | "discard" | "restore" | "force">(null);

  function run(action: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, done: string) {
    start(async () => {
      const result = await action().catch(() => null);
      if (!result) {
        setOpen(null);
        toast.error(SERVER_DOWN);
        return;
      }
      if (!result.ok) {
        setOpen(null);
        toast.error(result.error);
        return;
      }
      const data = result.data as { editedSince?: boolean } | null;
      if (data?.editedSince) {
        // The post was edited after the rewrite went on: ask again before undoing those edits too.
        setOpen("force");
        return;
      }
      setOpen(null);
      toast.success(done);
      router.refresh();
    });
  }

  if (state === "pending") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => setOpen("apply")} disabled={pending || editedSince} title={editedSince ? "The post was edited after this rewrite was written" : undefined}>
          Apply
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen("discard")} disabled={pending}>
          Discard
        </Button>
        <ConfirmDialog
          open={open === "apply"}
          onOpenChange={(next) => setOpen(next ? "apply" : null)}
          title="Put this rewrite on the post?"
          description={
            <>
              &ldquo;{title}&rdquo; gets the new text{live ? ", live at once" : ""}. Its address, language, publish date and translations stay. The old text is kept:
              Restore puts it back in one click.
            </>
          }
          confirmLabel="Apply"
          pending={pending}
          onConfirm={() => run(() => applyBlogRewrite(rewriteId), "Rewrite applied")}
        />
        <ConfirmDialog
          open={open === "discard"}
          onOpenChange={(next) => setOpen(next ? "discard" : null)}
          title="Discard this rewrite?"
          description={<>&ldquo;{title}&rdquo; keeps its text. The rewrite is not used.</>}
          confirmLabel="Discard"
          tone="danger"
          pending={pending}
          onConfirm={() => run(() => discardBlogRewrite(rewriteId), "Rewrite discarded")}
        />
      </div>
    );
  }
  if (state !== "applied") return null;
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen("restore")} disabled={pending}>
        <RotateCcw aria-hidden="true" />
        Restore
      </Button>
      <ConfirmDialog
        open={open === "restore"}
        onOpenChange={(next) => setOpen(next ? "restore" : null)}
        title="Put the old text back?"
        description={<>&ldquo;{title}&rdquo; gets back the text it had before this rewrite{live ? ", live at once" : ""}.</>}
        confirmLabel="Restore"
        pending={pending}
        onConfirm={() => run(() => restoreBlogRewrite(rewriteId), "Old text restored")}
      />
      <ConfirmDialog
        open={open === "force"}
        onOpenChange={(next) => setOpen(next ? "force" : null)}
        title="The post was edited after the rewrite"
        description="Putting the old text back also undoes those later edits. Restore anyway?"
        confirmLabel="Restore anyway"
        tone="danger"
        pending={pending}
        onConfirm={() => run(() => restoreBlogRewrite(rewriteId, true), "Old text restored")}
      />
    </>
  );
}
