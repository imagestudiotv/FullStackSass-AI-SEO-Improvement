"use client";

import { ArrowDown, ArrowUp, Plus, Save, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveTrustedLogos, searchTrustedLogos, type PickedLogo } from "@/lib/admin/trusted-logos";
import { TRUSTED_LOGOS_MAX, TRUSTED_LOGOS_MIN, type TrustedLogo } from "@/lib/marketing/trusted-rules";

import { AdminSection } from "../_ui/page";
import { useUnsavedChanges } from "../_ui/use-unsaved-changes";

const SEARCH_DELAY_MS = 250;

function Business({ logo }: { logo: TrustedLogo }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
        {logo.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- the business's own logo, from our storage or its website.
          <img src={logo.logoUrl} alt="" className="size-full object-contain" loading="lazy" referrerPolicy="no-referrer" />
        ) : null}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{logo.name}</p>
        <p className="truncate text-xs text-muted-foreground">@{logo.handle}</p>
      </div>
    </div>
  );
}

/** The picked businesses in order, beside a search of those that may be picked. The server checks every pick again. */
export function LogoPicker({ picked: saved, candidates: first }: { picked: PickedLogo[]; candidates: TrustedLogo[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [savedIds, setSavedIds] = useState(() => saved.map((logo) => logo.id).join());
  const [picked, setPicked] = useState(saved);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(first);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const changed = picked.map((logo) => logo.id).join() !== savedIds;
  useUnsavedChanges(changed);

  useEffect(() => {
    const ask = ++latest.current;
    const words = query.trim();
    const timer = setTimeout(
      async () => {
        const rows = words ? await searchTrustedLogos(words).catch(() => null) : first;
        // Only the last search typed may answer.
        if (ask !== latest.current) return;
        setFailed(rows === null);
        if (rows) setFound(rows);
      },
      words ? SEARCH_DELAY_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [query, first]);

  const full = picked.length >= TRUSTED_LOGOS_MAX;
  const ids = new Set(picked.map((logo) => logo.id));
  const shown = picked.filter((logo) => logo.shown).length;

  const move = (index: number, by: -1 | 1) =>
    setPicked((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  function save() {
    start(async () => {
      const result = await saveTrustedLogos(picked.map((logo) => logo.id)).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.error ?? "The server did not finish this. Try again.");
        return;
      }
      setPicked(result.data.picked);
      setSavedIds(result.data.picked.map((logo) => logo.id).join());
      toast.success("Saved: the homepage shows these logos now");
      router.refresh();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <AdminSection
        title={`On the homepage (${picked.length} of ${TRUSTED_LOGOS_MAX})`}
        bodyClassName="p-0"
        description={shown < TRUSTED_LOGOS_MIN ? `${shown} can be shown now: the row appears from ${TRUSTED_LOGOS_MIN}.` : "In this order, left to right."}
        actions={
          <Button onClick={save} disabled={!changed || pending}>
            <Save aria-hidden="true" />
            {pending ? "Saving" : "Save"}
          </Button>
        }
      >
        {picked.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No logos chosen yet. Add businesses from the list.</p>
        ) : (
          <ol className="divide-y" aria-label="Logos on the homepage, in order">
            {picked.map((logo, index) => (
              <li key={logo.id} className="flex items-center gap-2 px-4 py-2.5 sm:px-5">
                <span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <Business logo={logo} />
                {logo.shown ? null : (
                  <span className="shrink-0 rounded-md bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning" title="Its profile is hidden, removed or has no logo">
                    Not shown
                  </span>
                )}
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon" onClick={() => move(index, -1)} disabled={index === 0 || pending} aria-label={`Move ${logo.name} up`}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => move(index, 1)} disabled={index === picked.length - 1 || pending} aria-label={`Move ${logo.name} down`}>
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setPicked((list) => list.filter((item) => item.id !== logo.id))} disabled={pending} aria-label={`Remove ${logo.name}`}>
                    <X aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </AdminSection>

      <AdminSection title="Network businesses" description="Visible profiles with a logo. Search by name, @handle or website." bodyClassName="p-0">
        <div className="relative border-b px-4 py-3 sm:px-5">
          <Search className="pointer-events-none absolute left-7 top-1/2 size-4 -translate-y-1/2 text-muted-foreground sm:left-8" aria-hidden="true" />
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search businesses" aria-label="Search businesses" className="pl-9" maxLength={80} />
        </div>
        <div aria-live="polite">
          {failed ? <p className="px-5 py-8 text-center text-sm text-destructive">The search did not work. Try again.</p> : null}
          {!failed && found.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted-foreground">No visible business with a logo matches.</p> : null}
        </div>
        {!failed && found.length > 0 ? (
          <ul className="max-h-[560px] divide-y overflow-y-auto" aria-label="Businesses you can add">
            {found.map((logo) => (
              <li key={logo.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <Business logo={logo} />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ids.has(logo.id) || full || pending}
                  onClick={() => setPicked((list) => [...list, { ...logo, shown: true }])}
                  aria-label={ids.has(logo.id) ? `${logo.name} is added` : `Add ${logo.name}`}
                >
                  {ids.has(logo.id) ? null : <Plus aria-hidden="true" />}
                  {ids.has(logo.id) ? "Added" : "Add"}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </AdminSection>
    </div>
  );
}
