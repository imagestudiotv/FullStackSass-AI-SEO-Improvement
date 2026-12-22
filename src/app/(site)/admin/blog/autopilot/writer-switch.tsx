"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setBlogWriterV2 } from "@/lib/admin/blog-rewrite";

/**
 * "New blog writer" (Daniel, 2026-12-12; lib/blog/writer-v2/switch.ts). Off
 * by default: the autopilot writes as it always has. On: each new article is
 * planned to a length that fits its topic, answers first, and is checked
 * before it is saved (with one targeted fix when the check fails).
 */
export function WriterSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [on, setOn] = useState(enabled);
  const id = useId();

  function toggle(next: boolean) {
    setOn(next);
    start(async () => {
      const result = await setBlogWriterV2(next).catch(() => null);
      if (!result || !result.ok) {
        setOn(!next);
        toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
        return;
      }
      toast.success(result.data.enabled ? "New blog writer on" : "New blog writer off");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 max-w-3xl">
          <h2 id={`${id}-heading`} className="font-medium">
            New blog writer
          </h2>
          <p id={`${id}-help`} className="mt-0.5 text-sm text-muted-foreground">
            {on
              ? "On: each new article gets a length that fits its topic (about 1,000 to 1,700 words, like the clients' articles), answers the question first, has 6 to 8 sections and only real FAQs, and is checked before it is saved. A draft that fails the check is fixed once; if it still fails it is saved as a draft with the reasons. Comparison topics use the writer below as before."
              : "Off: the autopilot writes as before (long articles in the blog's house style). Turn it on to write new articles the new way: shorter where the topic allows, answer first, and checked before they are saved."}
          </p>
          <p className="mt-2 text-sm">
            <Link href="/admin/blog/rewrite" className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
              Rewrite posts that get Google impressions
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={on} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading ${id}-help`} />
          {on ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}
