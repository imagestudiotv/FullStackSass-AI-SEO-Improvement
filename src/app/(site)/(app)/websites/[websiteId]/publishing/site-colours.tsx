"use client";

import { Loader2, Pipette } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { readWebsiteColours, type ReadColoursResult } from "@/lib/brand/look-actions";
import type { SiteLook } from "@/lib/brand/site-look";
import type { SiteColoursCopy } from "@/lib/i18n/dec18-banners";

/**
 * Under the brand colour: the colours found on the customer's website, which
 * the article banners use while no brand colour is chosen, and the button
 * that reads them now. What it finds also shows in the banners' preview.
 */
export function SiteColours({
  websiteId,
  look,
  chosen,
  onRead,
  disabled,
  t,
}: {
  websiteId: string;
  look: SiteLook | null;
  /** The customer chose a brand colour: theirs is used. */
  chosen: boolean;
  onRead: (look: SiteLook) => void;
  disabled?: boolean;
  t: SiteColoursCopy;
}) {
  const [reading, start] = useTransition();
  const [result, setResult] = useState<ReadColoursResult["status"] | null>(null);

  const read = () =>
    start(async () => {
      const answer = await readWebsiteColours(websiteId).catch(() => null);
      if (!answer?.ok) {
        setResult("failed");
        return;
      }
      setResult(answer.data.status);
      if (answer.data.look) onRead(answer.data.look);
    });

  const colours = look?.color ? [{ hex: look.color, name: t.main }, ...(look.second ? [{ hex: look.second, name: t.second }] : [])] : [];
  const message = result === "failed" ? t.failed : result === "wait" ? t.wait : result !== null && colours.length === 0 ? t.nothing : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button type="button" variant="outline" size="sm" onClick={read} disabled={disabled || reading}>
          {reading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Pipette className="size-4" aria-hidden="true" />}
          {reading ? t.reading : t.read}
        </Button>
        {colours.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
            <span>{t.found}</span>
            {colours.map((colour) => (
              <span key={colour.name} className="inline-flex items-center gap-1.5">
                <span className="size-4 shrink-0 rounded border border-input" style={{ backgroundColor: colour.hex }} aria-hidden="true" />
                <span>
                  {colour.name} <span className="font-mono text-xs">{colour.hex}</span>
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{t.hint}</p>
      {chosen && colours.length > 0 ? <p className="text-xs leading-5 text-muted-foreground">{t.yoursWins}</p> : null}
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
    </div>
  );
}
