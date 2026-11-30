"use client";

import { BadgeCheck, ExternalLink, ListChecks, Loader2, Pencil, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeLikeSelect } from "@/components/ui/native-like-select";
import { WorkspaceSection } from "@/components/workspace/section";
import { format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { addBusinessFact, deleteBusinessFact, updateBusinessFact } from "@/lib/quality/facts-actions";
import type { BusinessFactKind } from "@/lib/quality/facts";

/**
 * The business facts sheet on the Profile page (quality v2): what the
 * analysis read on the site, each fact with the page it came from, marked
 * "From your site, please check" until the customer edits it. Edit, remove
 * and add save at once, like the competitors; an edited or added fact is the
 * customer's ("Checked by you") and a re-analysis never replaces it.
 */

export type FactRow = { id: string; kind: BusinessFactKind; text: string; sourceUrl: string | null; origin: "site" | "customer" };

const KINDS: BusinessFactKind[] = ["service", "package", "price", "location", "years_in_business", "team", "client", "award", "contact", "other"];

function errorText(error: string, t: Messages["app"]["quality"]): string {
  return error === "empty" ? t.factEmpty : error === "full" ? t.factsFull : t.failed;
}

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.hostname : parsed.pathname;
  } catch {
    return url;
  }
}

export function BusinessFactsSection({
  websiteId,
  facts,
  google,
  canEdit,
  t,
}: {
  websiteId: string;
  facts: FactRow[];
  /** Google's view of the listing, when it was found. */
  google: { rating: number | null; reviewCount: number | null; mapsUrl: string | null } | null;
  canEdit: boolean;
  t: Messages["app"]["quality"];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ kind: BusinessFactKind; text: string }>({ kind: "other", text: "" });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    setBusy(key);
    const result = await action();
    setBusy(null);
    if (!result.ok) {
      toast.error(errorText(result.error ?? "", t));
      return false;
    }
    toast.success(done);
    setEditing(null);
    setAdding(false);
    router.refresh();
    return true;
  }

  const editor = (key: string, onSave: () => void) => (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <NativeLikeSelect
        aria-label={t.kindLabel}
        size="sm"
        value={draft.kind}
        onChange={(event) => setDraft((d) => ({ ...d, kind: event.target.value as BusinessFactKind }))}
        className="sm:w-40"
      >
        {KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {t.kinds[kind]}
          </option>
        ))}
      </NativeLikeSelect>
      <Input
        aria-label={t.factsTitle}
        value={draft.text}
        maxLength={200}
        placeholder={t.addPlaceholder}
        onChange={(event) => setDraft((d) => ({ ...d, text: event.target.value }))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onSave();
          }
        }}
        className="min-w-0 flex-1"
        autoFocus
      />
      <div className="flex shrink-0 gap-2">
        <Button size="sm" onClick={onSave} disabled={busy === key}>
          {busy === key ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
          {t.save}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setEditing(null);
            setAdding(false);
          }}
        >
          {t.cancel}
        </Button>
      </div>
    </div>
  );

  return (
    <WorkspaceSection
      id="business-facts"
      icon={ListChecks}
      title={t.factsTitle}
      description={t.factsHelp}
      actions={
        canEdit && !adding ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setDraft({ kind: "other", text: "" });
              setEditing(null);
              setAdding(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t.addFact}
          </Button>
        ) : null
      }
      bodyClassName="space-y-3"
    >
      {google && google.rating !== null && google.reviewCount !== null ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Star className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
          {google.mapsUrl ? (
            <a href={google.mapsUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {format(t.googleRating, { rating: String(google.rating), count: String(google.reviewCount) })}
            </a>
          ) : (
            format(t.googleRating, { rating: String(google.rating), count: String(google.reviewCount) })
          )}
        </p>
      ) : null}

      {adding ? editor("new", () => void run("new", () => addBusinessFact(websiteId, draft), t.factSaved)) : null}

      {facts.length === 0 && !adding ? <p className="text-sm text-muted-foreground">{t.factsEmpty}</p> : null}

      {facts.length === 0 ? null : (
      <ul className="divide-y rounded-lg border">
        {facts.map((fact) => (
          <li key={fact.id} className="px-3 py-2.5">
            {editing === fact.id ? (
              editor(fact.id, () => void run(fact.id, () => updateBusinessFact(websiteId, fact.id, draft), t.factSaved))
            ) : (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="mr-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.kinds[fact.kind]}</span>
                    {fact.text}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {fact.origin === "site" ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                        <Sparkles className="size-3" aria-hidden="true" />
                        {t.fromSite}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <BadgeCheck className="size-3" aria-hidden="true" />
                        {t.byYou}
                      </span>
                    )}
                    {fact.sourceUrl ? (
                      <a
                        href={fact.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 underline underline-offset-2"
                        title={t.sourcePage}
                      >
                        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{pathOf(fact.sourceUrl)}</span>
                      </a>
                    ) : null}
                  </p>
                </div>
                {canEdit ? (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={t.edit}
                      onClick={() => {
                        setAdding(false);
                        setDraft({ kind: fact.kind, text: fact.text });
                        setEditing(fact.id);
                      }}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={t.remove}
                      disabled={busy === `delete:${fact.id}`}
                      onClick={() => void run(`delete:${fact.id}`, () => deleteBusinessFact(websiteId, fact.id), t.factRemoved)}
                    >
                      {busy === `delete:${fact.id}` ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3.5" aria-hidden="true" />}
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
      )}
    </WorkspaceSection>
  );
}
