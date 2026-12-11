"use client";

import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveImageStudioCopy } from "@/lib/admin/image-studio-story";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config";
import { CASE_STUDY_COPY } from "@/lib/marketing/case-study-image-studio";
import {
  COPY_LIMITS,
  COPY_SECTIONS,
  copyValue,
  listToText,
  markers,
  textToList,
  type CaseStudyCopyChanges,
  type CopyField,
  type CopyValue,
  type FaqEntry,
} from "@/lib/success-stories/image-studio-copy";

import { AdminSection } from "../../_ui/page";
import { useUnsavedChanges } from "../../_ui/use-unsaved-changes";

/**
 * Admin -> Success stories -> Image Studio -> Page text (Daniel, 2026-12-11:
 * "can I having like the full edit, replacing text and everything is present
 * on that page"): every text on the story page, section by section, in the
 * language chosen at the top. Each field starts with what the page shows
 * now; "Original" puts back the text written in code. One Save keeps every
 * language (lib/success-stories/image-studio-copy.ts keeps only the changes).
 */

/** As a field is edited: lines and paragraphs as text (a list's items with a blank line between), questions as entries. */
type Draft = string | FaqEntry[];
type Drafts = Record<Locale, Record<string, Draft>>;

const original = (locale: Locale, field: CopyField) => copyValue(CASE_STUDY_COPY[locale], field.path) as CopyValue;

function toDraft(field: CopyField, value: CopyValue): Draft {
  if (field.kind === "list") return listToText(value as string[]);
  if (field.kind === "faq") return (value as FaqEntry[]).map((entry) => ({ ...entry }));
  return value as string;
}

function fromDraft(field: CopyField, draft: Draft): CopyValue {
  return field.kind === "list" ? textToList(draft as string) : draft;
}

function initialDrafts(changes: CaseStudyCopyChanges): Drafts {
  const drafts = {} as Drafts;
  for (const locale of LOCALES) {
    drafts[locale] = {};
    for (const section of COPY_SECTIONS) {
      for (const field of section.fields) drafts[locale][field.path] = toDraft(field, changes[locale]?.[field.path] ?? original(locale, field));
    }
  }
  return drafts;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** True when the field, as edited, is not the text written in code. */
function changed(locale: Locale, field: CopyField, draft: Draft): boolean {
  return !same(fromDraft(field, draft), original(locale, field));
}

export function PageTextEditor({ locale, changes }: { locale: Locale; changes: CaseStudyCopyChanges }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Drafts>(() => initialDrafts(changes));
  const [drafts, setDrafts] = useState<Drafts>(saved);
  const [pending, start] = useTransition();
  const dirty = !same(drafts, saved);
  useUnsavedChanges(dirty);

  function set(path: string, value: Draft) {
    setDrafts((current) => ({ ...current, [locale]: { ...current[locale], [path]: value } }));
  }

  function save() {
    const sent = drafts;
    const payload: CaseStudyCopyChanges = {};
    for (const target of LOCALES) {
      payload[target] = {};
      for (const section of COPY_SECTIONS) {
        for (const field of section.fields) payload[target]![field.path] = fromDraft(field, sent[target][field.path]);
      }
    }
    start(async () => {
      const result = await saveImageStudioCopy(payload).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this - your text is still here. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Page text saved - it is live");
      const next = initialDrafts(result.data);
      setSaved(next);
      setDrafts(next);
      router.refresh();
    });
  }

  const changedIn = (target: Locale) =>
    COPY_SECTIONS.flatMap((section) => section.fields).filter((field) => changed(target, field, drafts[target][field.path])).length;

  return (
    <AdminSection
      id="page-text"
      title="Page text"
      description={`Every text on the story page, in ${LOCALE_NAMES[locale]} (switch language at the top). Each field shows what the page says now; "Original" puts back the text RepGet wrote. Save keeps every language at once.`}
      actions={
        <Button onClick={save} disabled={pending || !dirty}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Save page text
        </Button>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Changed from the original:{" "}
        {LOCALES.map((target) => `${target.toUpperCase()} ${changedIn(target)}`).join(" · ")}. Words in braces, such as {"{date}"}, are filled in on
        the page - keep or move them; the page has no other ones.
      </p>
      <div className="space-y-2">
        {COPY_SECTIONS.map((section) => {
          const count = section.fields.filter((field) => changed(locale, field, drafts[locale][field.path])).length;
          return (
            <details key={section.id} className="group rounded-xl border bg-background" data-testid={`copy-section-${section.id}`}>
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{section.title}</span>
                  {section.where ? <span className="block text-xs text-muted-foreground">{section.where}</span> : null}
                </span>
                {count > 0 ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{count} changed</span> : null}
                <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none">
                  ›
                </span>
              </summary>
              <div className="space-y-5 border-t px-4 py-4">
                {section.fields.map((field) => (
                  <CopyFieldInput
                    key={`${locale}:${field.path}`}
                    locale={locale}
                    field={field}
                    value={drafts[locale][field.path]}
                    onChange={(value) => set(field.path, value)}
                  />
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </AdminSection>
  );
}

function CopyFieldInput({ locale, field, value, onChange }: { locale: Locale; field: CopyField; value: Draft; onChange: (value: Draft) => void }) {
  const id = `copy-${locale}-${field.path.replace(/\./g, "-")}`;
  const isChanged = changed(locale, field, value);
  const fill = [...markers(original(locale, field))];
  const max = field.kind === "line" ? COPY_LIMITS.line : COPY_LIMITS.text;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={field.kind === "faq" ? undefined : id}>
          {field.label} <span className="font-normal text-muted-foreground">({LOCALE_NAMES[locale]})</span>
        </Label>
        {isChanged ? (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onChange(toDraft(field, original(locale, field)))}>
            <RotateCcw aria-hidden="true" />
            Original
            <span className="sr-only"> text of {field.label}</span>
          </Button>
        ) : null}
      </div>
      {field.kind === "line" ? (
        <Input id={id} lang={locale} value={value as string} maxLength={max} onChange={(event) => onChange(event.target.value)} />
      ) : field.kind === "text" ? (
        <Textarea id={id} lang={locale} rows={3} value={value as string} maxLength={max} onChange={(event) => onChange(event.target.value)} />
      ) : field.kind === "list" ? (
        <>
          <Textarea id={id} lang={locale} rows={6} value={value as string} onChange={(event) => onChange(event.target.value)} />
          <p className="text-xs text-muted-foreground">A blank line starts a new paragraph.</p>
        </>
      ) : (
        <FaqInput locale={locale} entries={value as FaqEntry[]} onChange={onChange} />
      )}
      {fill.length > 0 ? <p className="text-xs text-muted-foreground">Filled in on the page: {fill.map((marker) => `{${marker}}`).join(", ")}</p> : null}
      {field.kind !== "faq" && !(value as string).trim() ? <p className="text-xs text-muted-foreground">Empty: the page shows the original text.</p> : null}
    </div>
  );
}

function FaqInput({ locale, entries, onChange }: { locale: Locale; entries: FaqEntry[]; onChange: (value: FaqEntry[]) => void }) {
  const update = (index: number, patch: Partial<FaqEntry>) => onChange(entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  return (
    <div className="space-y-3">
      {entries.map((entry, index) => (
        <div key={index} className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Question ${index + 1}`}
              lang={locale}
              className="min-w-0 flex-1 font-medium"
              value={entry.q}
              maxLength={COPY_LIMITS.line}
              onChange={(event) => update(index, { q: event.target.value })}
            />
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove question ${index + 1}`} onClick={() => onChange(entries.filter((_, i) => i !== index))}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          <Textarea
            aria-label={`Answer ${index + 1}`}
            lang={locale}
            rows={3}
            value={entry.a}
            maxLength={COPY_LIMITS.text}
            onChange={(event) => update(index, { a: event.target.value })}
          />
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={entries.length >= COPY_LIMITS.faq} onClick={() => onChange([...entries, { q: "", a: "" }])}>
        <Plus aria-hidden="true" />
        Add a question
      </Button>
    </div>
  );
}
