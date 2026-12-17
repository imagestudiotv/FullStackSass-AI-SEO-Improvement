"use client";

import { Check, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { approveOwnArticle, restoreOwnArticle, setOwnWebsiteInNetwork, skipOwnArticle } from "@/lib/admin/blog-made-with";

import { ConfirmDialog } from "../confirm-dialog";

type Choice = "post" | "skip";

const CONFIRM: Record<Choice, { title: string; description: string; label: string }> = {
  post: {
    title: "Post this article to the blog?",
    description: "It goes live at once in the category “Made with RepGet”, with its pictures and its links. You can edit the blog post afterwards like any other.",
    label: "Approve and post",
  },
  skip: {
    title: "Skip this article?",
    description: "It leaves this list and is not posted. You can put it back later.",
    label: "Skip",
  },
};

/** "Approve and post" and "Skip" on one waiting article. After posting from its preview, the reader is taken back to the list. */
export function OwnArticleActions({ id, canPost, backToList = false }: { id: string; canPost: boolean; backToList?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState<Choice | null>(null);

  const done = () => {
    setChoice(null);
    if (backToList) router.push("/admin/blog/made-with");
    router.refresh();
  };

  function run(wanted: Choice) {
    start(async () => {
      if (wanted === "post") {
        const result = await approveOwnArticle(id).catch(() => null);
        if (!result) {
          toast.error("The server did not answer. Reload the page to see whether it was posted.");
          return;
        }
        if (!result.ok) {
          toast.error(result.error);
          setChoice(null);
          router.refresh();
          return;
        }
        toast.success(result.data.posted ? "Posted to the blog" : "This article is already on the blog", {
          description: result.data.coverMissing ? "Its cover could not be copied, so the post shows the drawn one. Add a cover in the editor." : undefined,
        });
        done();
        return;
      }
      const result = await skipOwnArticle(id).catch(() => null);
      if (!result?.ok) toast.error(result?.error ?? "The server did not finish this. Try again.");
      else toast.success("Skipped");
      done();
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" onClick={() => setChoice("post")} disabled={pending || !canPost}>
        <Check aria-hidden="true" />
        Approve and post
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => setChoice("skip")} disabled={pending}>
        <X aria-hidden="true" />
        Skip
      </Button>
      {choice ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? null : setChoice(null))}
          title={CONFIRM[choice].title}
          description={CONFIRM[choice].description}
          confirmLabel={CONFIRM[choice].label}
          pending={pending}
          onConfirm={() => run(choice)}
        />
      ) : null}
    </div>
  );
}

/** Puts a skipped article back in the list. */
export function RestoreOwnArticle({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await restoreOwnArticle(id).catch(() => null);
          if (!result?.ok) toast.error(result?.error ?? "The server did not finish this. Try again.");
          else toast.success("Back in the list");
          router.refresh();
        })
      }
    >
      <RotateCcw aria-hidden="true" />
      Put back in the list
    </Button>
  );
}

/** RepGet's own website in the Partner Network: off until turned on here. */
export function OwnWebsiteNetworkSwitch({ enabled, connected, domain }: { enabled: boolean; connected: boolean; domain: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function toggle(on: boolean) {
    start(async () => {
      const result = await setOwnWebsiteInNetwork(on).catch(() => null);
      if (!result?.ok) toast.error(result?.error ?? "The server did not finish this. Try again.");
      else toast.success(`${domain} in the Partner Network: ${result.data.enabled ? "on" : "off"}`);
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="own-network" className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-5">
      <div className="min-w-0 max-w-3xl space-y-1">
        <h2 id="own-network" className="font-medium">
          {domain} in the Partner Network
        </h2>
        <p id="own-network-text" className="text-sm text-muted-foreground">
          When on, RepGet&apos;s own website gives and receives partner links like any other website, and posting an article to this category counts as its connection. Every other rule of the
          network stays the same. Turning it off stops new links; links already placed stay.
        </p>
        {enabled && !connected ? <p className="text-sm text-warning">On, but not taking part yet: it starts once the first article is posted to “Made with RepGet”.</p> : null}
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby="own-network-text" />
        {enabled ? "On" : "Off"}
      </label>
    </section>
  );
}
