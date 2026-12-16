"use client";

import { ArrowDown, ArrowUp, CalendarPlus, ExternalLink, Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteImageStudioUpdate,
  saveImageStudioSettings,
  saveImageStudioUpdate,
  type ImageStudioStoryAdmin,
} from "@/lib/admin/image-studio-story";
import { DEFAULT_LOCALE, LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config";
import { CASE_STUDY_PATH } from "@/lib/marketing/case-study-image-studio";
import {
  CASE_STUDY_LIMITS,
  writtenLocales,
  type CaseStudySettings,
  type LocalizedText,
  type MonthlyUpdate,
  type MonthlyUpdateInput,
  type StoryFigure,
  type UpdateFigure,
} from "@/lib/success-stories/image-studio-fields";
import { cn } from "@/lib/utils";

import { ConfirmDialog } from "../../blog/confirm-dialog";
import { AdminPage, AdminPageHeader, AdminSection } from "../../_ui/page";
import { AdminStatus } from "../../_ui/status";
import { useUnsavedChanges } from "../../_ui/use-unsaved-changes";
import { PageTextEditor } from "./page-text-editor";
import { ReportEditor } from "./report-editor";

/**
 * Admin -> Success stories -> Image Studio (lib/admin/image-studio-story.ts):
 * the latest search report (report-editor.tsx), the case study's headline figures (and which go on the homepage card, with
 * its note), the page's dates, and the monthly updates. The owner writes
 * every language himself: the language buttons switch every text field at
 * once; a field left empty in a language shows the English text there (its
 * placeholder shows which).
 */

type Editing = { id: string | null; draft: MonthlyUpdateInput };

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** A label for a text field in the chosen language: "Label (Italiano)". */
const inLanguage = (label: string, locale: Locale) => `${label} (${LOCALE_NAMES[locale]})`;

function setText(text: LocalizedText, locale: Locale, value: string): LocalizedText {
  return { ...text, [locale]: value };
}

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={cn("text-xs tabular-nums", value.length > max ? "text-danger" : "text-muted-foreground")}>{value.length} / {max}</span>;
}

export function ImageStudioEditor({ data }: { data: ImageStudioStoryAdmin }) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [saved, setSaved] = useState<CaseStudySettings>(data.settings);
  const [settings, setSettings] = useState<CaseStudySettings>(data.settings);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<MonthlyUpdate | null>(null);
  const [pending, start] = useTransition();

  const settingsChanged = JSON.stringify(settings) !== JSON.stringify(saved);
  useUnsavedChanges(settingsChanged || editing !== null);

  const english = locale === DEFAULT_LOCALE;
  const onCard = settings.figures.filter((figure) => figure.onCard).length;

  function setFigure(index: number, patch: Partial<StoryFigure>) {
    setSettings((current) => ({ ...current, figures: current.figures.map((figure, i) => (i === index ? { ...figure, ...patch } : figure)) }));
  }
  function moveFigure(index: number, by: -1 | 1) {
    setSettings((current) => {
      const figures = [...current.figures];
      [figures[index], figures[index + by]] = [figures[index + by], figures[index]];
      return { ...current, figures };
    });
  }

  function saveSettings() {
    const sent = settings;
    start(async () => {
      const result = await saveImageStudioSettings(sent).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this - your changes are still here. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Figures saved - they are live");
      setSaved(result.data);
      setSettings(result.data);
      router.refresh();
    });
  }

  function saveUpdate() {
    if (!editing) return;
    const sent = editing;
    start(async () => {
      const result = await saveImageStudioUpdate({ id: sent.id, update: sent.draft }).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this - your text is still here. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.data.published ? "Update saved - it is live" : "Update saved as a draft");
      setEditing(null);
      router.refresh();
    });
  }

  function removeUpdate(update: MonthlyUpdate) {
    start(async () => {
      const result = await deleteImageStudioUpdate(update.id).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) toast.error(result.error);
      else toast.success("Update deleted");
      setDeleting(null);
      router.refresh();
    });
  }

  const setDraft = (patch: Partial<MonthlyUpdateInput>) => setEditing((current) => (current ? { ...current, draft: { ...current.draft, ...patch } } : current));
  const setDraftFigure = (index: number, patch: Partial<UpdateFigure>) =>
    setEditing((current) =>
      current ? { ...current, draft: { ...current.draft, figures: current.draft.figures.map((figure, i) => (i === index ? { ...figure, ...patch } : figure)) } } : current,
    );

  const updateForm = editing ? (
    <div className="space-y-5 rounded-xl border border-primary/40 bg-background p-4" data-testid="update-form">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="update-month">Month</Label>
          <Input id="update-month" type="month" className="w-44" value={editing.draft.month} onChange={(e) => setDraft({ month: e.target.value })} />
        </div>
        <label className="flex items-center gap-3 pb-1.5">
          <Switch checked={editing.draft.published} onCheckedChange={(value) => setDraft({ published: value })} aria-label="Published" />
          <span className="text-sm">
            <span className="block font-medium">Published</span>
            <span className="block text-xs text-muted-foreground">Off: a draft, only on the preview.</span>
          </span>
        </label>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor="update-title">{inLanguage("Title", locale)}</Label>
          <Counter value={editing.draft.title[locale] ?? ""} max={CASE_STUDY_LIMITS.updateTitle} />
        </div>
        <Input
          id="update-title"
          lang={locale}
          value={editing.draft.title[locale] ?? ""}
          maxLength={CASE_STUDY_LIMITS.updateTitle}
          placeholder={english ? "November: the first full month" : editing.draft.title.en || ""}
          onChange={(e) => setDraft({ title: setText(editing.draft.title, locale, e.target.value) })}
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor="update-body">{inLanguage("Text", locale)}</Label>
          <Counter value={editing.draft.body[locale] ?? ""} max={CASE_STUDY_LIMITS.updateBody} />
        </div>
        <Textarea
          id="update-body"
          lang={locale}
          rows={8}
          value={editing.draft.body[locale] ?? ""}
          maxLength={CASE_STUDY_LIMITS.updateBody}
          placeholder={english ? "What changed this month, against the starting point. Leave a blank line between paragraphs." : editing.draft.body.en || ""}
          onChange={(e) => setDraft({ body: setText(editing.draft.body, locale, e.target.value) })}
        />
        <p className="text-xs text-muted-foreground">Plain text. A blank line starts a new paragraph.</p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Figures for the month (optional)</p>
        {editing.draft.figures.map((figure, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={`Update figure ${index + 1}: value`}
              className="w-28"
              value={figure.value}
              maxLength={CASE_STUDY_LIMITS.value}
              placeholder="146"
              onChange={(e) => setDraftFigure(index, { value: e.target.value })}
            />
            <Input
              aria-label={`Update figure ${index + 1}: ${inLanguage("label", locale)}`}
              lang={locale}
              className="min-w-0 flex-1"
              value={figure.label[locale] ?? ""}
              maxLength={CASE_STUDY_LIMITS.label}
              placeholder={english ? "clicks from Google in the last week" : figure.label.en || ""}
              onChange={(e) => setDraftFigure(index, { label: setText(figure.label, locale, e.target.value) })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove update figure ${index + 1}`}
              onClick={() => setDraft({ figures: editing.draft.figures.filter((_, i) => i !== index) })}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={editing.draft.figures.length >= CASE_STUDY_LIMITS.updateFigures}
          onClick={() => setDraft({ figures: [...editing.draft.figures, { value: "", label: {} }] })}
        >
          <Plus aria-hidden="true" />
          Add a figure
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button onClick={saveUpdate} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {editing.id ? "Save update" : "Add update"}
        </Button>
        <Button variant="ghost" onClick={() => setEditing(null)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <AdminPage width="default">
      <AdminPageHeader
        back={{ href: "/admin/success-stories", label: "All success stories" }}
        title="Image Studio"
        description="The case study at /success-stories/image-studio, pinned first on every page: its search report, figures, dates, monthly updates and, under Page text, every other word on it. You write every language yourself."
        meta={<AdminStatus tone="success" label="Pinned" />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="lg" asChild>
              <a href={`/admin/success-stories/image-studio/preview?lang=${locale}`} target="_blank" rel="noopener">
                <Eye aria-hidden="true" />
                Preview with drafts
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <a href={CASE_STUDY_PATH} target="_blank" rel="noopener">
                <ExternalLink aria-hidden="true" />
                View the page
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          </div>
        }
      />

      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-xl border bg-card/95 px-4 py-3 backdrop-blur" role="group" aria-label="Language you are writing in">
        <span className="text-sm font-medium">Writing in</span>
        <div className="flex flex-wrap gap-1.5">
          {LOCALES.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={option === locale ? "default" : "outline"}
              aria-pressed={option === locale}
              onClick={() => setLocale(option)}
            >
              {LOCALE_NAMES[option]}
            </Button>
          ))}
        </div>
        {!english ? <span className="text-xs text-muted-foreground">Empty fields show the English text (in grey).</span> : null}
      </div>

      <ReportEditor report={data.report} />

      <AdminSection
        id="figures"
        title="Headline figures"
        description="The four October figures (keywords, plan, articles, AI questions) are the numbers of the growth strategy's steps while their English label is unchanged; a figure with a new label is shown under the results. Tick up to 3 for the homepage card and the /success-stories card; the card label is the homepage's shorter wording."
        actions={
          <Button onClick={saveSettings} disabled={pending || !settingsChanged}>
            {pending && !editing ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Save figures
          </Button>
        }
      >
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="updated-on">Updated on</Label>
              <Input id="updated-on" type="date" value={settings.updatedOn} onChange={(e) => setSettings((current) => ({ ...current, updatedOn: e.target.value }))} />
              <p className="text-xs text-muted-foreground">{"“Updated …” beside the growth journal. Change it with each monthly update."}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="next-update">Next update (optional)</Label>
              <Input
                id="next-update"
                type="date"
                value={settings.nextUpdate ?? ""}
                onChange={(e) => setSettings((current) => ({ ...current, nextUpdate: e.target.value || null }))}
              />
              <p className="text-xs text-muted-foreground">{"Empty: the page shows no “next update” date."}</p>
            </div>
          </div>

          <ol className="space-y-3">
            {settings.figures.map((figure, index) => (
              <li key={index} className="space-y-3 rounded-xl border bg-background p-4" data-testid="figure-row">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-6 text-sm text-muted-foreground tabular-nums">{index + 1}</span>
                  <Input
                    aria-label={`Figure ${index + 1}: value`}
                    className="w-32 font-mono"
                    value={figure.value}
                    maxLength={CASE_STUDY_LIMITS.value}
                    onChange={(e) => setFigure(index, { value: e.target.value })}
                    placeholder="291"
                  />
                  <label className="ml-auto flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={figure.onCard}
                      disabled={!figure.onCard && onCard >= CASE_STUDY_LIMITS.cardFigures}
                      onChange={(e) => setFigure(index, { onCard: e.target.checked })}
                    />
                    On the homepage card
                  </label>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => moveFigure(index, -1)} aria-label={`Move figure ${index + 1} up`}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === settings.figures.length - 1}
                    onClick={() => moveFigure(index, 1)}
                    aria-label={`Move figure ${index + 1} down`}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={settings.figures.length <= 1}
                    onClick={() => setSettings((current) => ({ ...current, figures: current.figures.filter((_, i) => i !== index) }))}
                    aria-label={`Remove figure ${index + 1}`}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={`figure-${index}-label`} className="text-xs text-muted-foreground">
                      {inLanguage("Label on the page", locale)}
                    </Label>
                    <Input
                      id={`figure-${index}-label`}
                      lang={locale}
                      value={figure.label[locale] ?? ""}
                      maxLength={CASE_STUDY_LIMITS.label}
                      placeholder={english ? "keywords researched on day one" : figure.label.en || ""}
                      onChange={(e) => setFigure(index, { label: setText(figure.label, locale, e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`figure-${index}-card`} className="text-xs text-muted-foreground">
                      {inLanguage("Label on the homepage card", locale)}
                    </Label>
                    <Input
                      id={`figure-${index}-card`}
                      lang={locale}
                      value={figure.cardLabel[locale] ?? ""}
                      maxLength={CASE_STUDY_LIMITS.cardLabel}
                      disabled={!figure.onCard}
                      placeholder={figure.cardLabel.en || figure.label[locale] || figure.label.en || ""}
                      onChange={(e) => setFigure(index, { cardLabel: setText(figure.cardLabel, locale, e.target.value) })}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={settings.figures.length >= CASE_STUDY_LIMITS.figures}
            onClick={() => setSettings((current) => ({ ...current, figures: [...current.figures, { value: "", label: {}, cardLabel: {}, onCard: false }] }))}
          >
            <Plus aria-hidden="true" />
            Add a figure
          </Button>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <Label htmlFor="card-note">{inLanguage("Note under the homepage card's figures", locale)}</Label>
              <Counter value={settings.cardNote[locale] ?? ""} max={CASE_STUDY_LIMITS.cardNote} />
            </div>
            <Input
              id="card-note"
              lang={locale}
              value={settings.cardNote[locale] ?? ""}
              maxLength={CASE_STUDY_LIMITS.cardNote}
              placeholder={english ? "Published baseline, October 2026. Not a forecast or growth guarantee." : settings.cardNote.en || ""}
              onChange={(e) => setSettings((current) => ({ ...current, cardNote: setText(current.cardNote, locale, e.target.value) }))}
            />
          </div>
        </div>
      </AdminSection>

      <AdminSection
        id="updates"
        title="Monthly updates"
        description="Added to the growth journal on the story page, oldest month first, in the visitor's language: the first figure large, the first paragraph, the rest behind “Read the full update”. One update per month."
        actions={
          <Button
            variant="outline"
            disabled={pending || editing !== null}
            onClick={() => setEditing({ id: null, draft: { month: thisMonth(), title: {}, body: {}, figures: [], published: false } })}
          >
            <CalendarPlus aria-hidden="true" />
            {"Add this month's update"}
          </Button>
        }
      >
        <div className="space-y-3">
          {editing && editing.id === null ? updateForm : null}
          {data.updates.length === 0 && !editing ? (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              No monthly updates yet. Add the first one after a month of RepGet: it shows in the growth journal on the story page.
            </p>
          ) : null}
          <ul className="space-y-3">
            {data.updates.map((update) =>
              editing?.id === update.id ? (
                <li key={update.id}>{updateForm}</li>
              ) : (
                <li key={update.id} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background p-4 sm:flex-row sm:items-start" data-testid="update-row">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-primary">{monthName(update.month)}</p>
                    <p className="mt-0.5 font-semibold wrap-anywhere">{update.title.en}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {update.published ? <AdminStatus tone="success" label="Published" /> : <AdminStatus tone="neutral" label="Draft" title="Only on the preview" />}
                      <span>
                        Written in:{" "}
                        {writtenLocales(update.body)
                          .map((written) => written.toUpperCase())
                          .join(" · ")}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending || editing !== null}
                      onClick={() =>
                        setEditing({
                          id: update.id,
                          draft: { month: update.month, title: update.title, body: update.body, figures: update.figures, published: update.published },
                        })
                      }
                    >
                      <Pencil aria-hidden="true" />
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" disabled={pending || editing !== null} onClick={() => setDeleting(update)}>
                      <Trash2 aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </li>
              ),
            )}
          </ul>
        </div>
      </AdminSection>

      <PageTextEditor locale={locale} changes={data.copy} />

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? null : setDeleting(null))}
          title="Delete this monthly update?"
          description={`The ${monthName(deleting.month)} update is deleted for good, in every language.${deleting.published ? " It disappears from the story page at once." : ""}`}
          confirmLabel="Delete update"
          tone="danger"
          pending={pending}
          onConfirm={() => removeUpdate(deleting)}
        />
      ) : null}
    </AdminPage>
  );
}
