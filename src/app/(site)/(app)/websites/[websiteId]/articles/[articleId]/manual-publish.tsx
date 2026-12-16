"use client";

import { Check, Copy, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import { MANUAL_PUBLISH_COPY } from "@/lib/i18n/dec17-articles-delivery";
import { format } from "@/lib/i18n/format";
import { LIVE_LINK_COPY } from "@/lib/i18n/live-link";

import { copyArticle } from "./copy-article";

/**
 * The way to publish without a connection: copy or download, paste, give the
 * address back. Shown only for a text the customer may take out of RepGet
 * (checkReleasable) and that is not on the website yet. The file itself is in
 * the page's Download menu.
 */
export function ManualPublish({ downloadHref, unsaved, locale }: { downloadHref: string; unsaved: boolean; locale: Locale }) {
  const t = MANUAL_PUBLISH_COPY[locale];
  const [state, setState] = useState<"idle" | "copying" | "copied" | "failed">("idle");

  async function copy() {
    setState("copying");
    const copied = await copyArticle(downloadHref);
    setState(copied ? "copied" : "failed");
    if (copied) window.setTimeout(() => setState((now) => (now === "copied" ? "idle" : now)), 2000);
  }

  return (
    <div className="space-y-2 border-t pt-4 text-sm">
      <h3 className="font-medium">{t.title}</h3>
      <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>{t.stepCopy}</li>
        <li>{t.stepPaste}</li>
        <li>{format(t.stepLink, { box: LIVE_LINK_COPY[locale].heading })}</li>
      </ol>
      <Button type="button" variant="outline" className="h-auto min-h-8 whitespace-normal text-left" disabled={unsaved || state === "copying"} onClick={copy}>
        {state === "copying" ? (
          <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : state === "copied" ? (
          <Check aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
        {state === "copied" ? t.copied : t.copy}
      </Button>
      {unsaved ? <p className="text-xs leading-5 text-muted-foreground">{t.saveFirst}</p> : null}
      <p role="status" className={state === "failed" ? "text-xs leading-5 text-destructive" : "sr-only"}>
        {state === "failed" ? t.copyFailed : state === "copied" ? t.copied : ""}
      </p>
    </div>
  );
}
