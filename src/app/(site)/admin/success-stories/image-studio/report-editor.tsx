"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveImageStudioReport } from "@/lib/admin/image-studio-story";
import { caseStudyReport, type CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";
import { CaseStudyError } from "@/lib/success-stories/image-studio-fields";
import { cleanReport, REPORT_LIMITS, type CaseStudyReportInput } from "@/lib/success-stories/image-studio-report";

import { AdminSection } from "../../_ui/page";
import { useUnsavedChanges } from "../../_ui/use-unsaved-changes";

/**
 * Admin -> Success stories -> Image Studio -> Search report: the latest
 * report's numbers and the audit score (lib/success-stories/image-studio-
 * report.ts). Under the fields, what the page will work out from them.
 */

type Field = { key: keyof CaseStudyReportInput; label: string; hint: string; min: number; max: number; step?: string };

const FIELDS: Field[] = [
  { key: "clicks", label: "Clicks", hint: "Search Console, the report's total.", min: 1, max: REPORT_LIMITS.clicks },
  { key: "impressions", label: "Impressions", hint: "The full number: 56800, not 56.8K.", min: 1, max: REPORT_LIMITS.impressions },
  { key: "position", label: "Average position", hint: "One decimal at most, such as 14.4.", min: REPORT_LIMITS.position.min, max: REPORT_LIMITS.position.max, step: "0.1" },
  { key: "days", label: "Days in the report", hint: "28 for Search Console's “last 28 days”.", min: REPORT_LIMITS.days.min, max: REPORT_LIMITS.days.max },
  { key: "auditScore", label: "Audit score", hint: "Out of 100. The website's first RepGet audit.", min: 0, max: REPORT_LIMITS.score },
];

const toInput = (report: CaseStudyReportNumbers): CaseStudyReportInput => ({
  published: report.published,
  days: String(report.days),
  clicks: String(report.clicks),
  impressions: String(report.impressions),
  position: String(report.position),
  auditScore: String(report.auditScore),
});

const percent = (value: number, digits = 0) => value.toLocaleString("en-GB", { style: "percent", maximumFractionDigits: digits });
const signed = (value: number) => value.toLocaleString("en-GB", { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" });

/** What the page will show, or what is still wrong. */
function outcome(draft: CaseStudyReportInput): { ok: true; lines: string[] } | { ok: false; error: string } {
  try {
    const report = caseStudyReport(cleanReport(draft));
    const n = (value: number) => value.toLocaleString("en-GB");
    return {
      ok: true,
      lines: [
        `${report.clicks.multiple.toFixed(2)}× the clicks before RepGet · clicks ${signed(report.clicks.increase)} · impressions ${signed(report.impressions.increase)} · click-through rate ${percent(report.ctr, 1)}`,
        `Compared with about ${n(report.clicks.baseline)} clicks and ${n(report.impressions.baseline)} impressions in the same number of days before RepGet`,
        report.doubled && report.grew ? "The text says that clicks more than doubled" : "Some growth sentences use their neutral wording (Page text, “Wording when growth is smaller”)",
      ],
    };
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    throw error;
  }
}

export function ReportEditor({ report }: { report: CaseStudyReportNumbers }) {
  const router = useRouter();
  const [saved, setSaved] = useState<CaseStudyReportInput>(() => toInput(report));
  const [draft, setDraft] = useState<CaseStudyReportInput>(saved);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedChanges(dirty);
  const result = outcome(draft);

  const set = (key: keyof CaseStudyReportInput, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  function save() {
    const sent = draft;
    start(async () => {
      const answer = await saveImageStudioReport(sent).catch(() => null);
      if (!answer) {
        toast.error("The server did not finish this - your numbers are still here. Try again.");
        return;
      }
      if (!answer.ok) {
        toast.error(answer.error);
        return;
      }
      toast.success("Search report saved - it is live");
      const next = toInput(answer.data);
      setSaved(next);
      setDraft(next);
      router.refresh();
    });
  }

  return (
    <AdminSection
      id="report"
      title="Search report"
      description="The numbers at the top of the story page, in every language. The percentages, the bars, the click-through rate and the sentences that use them are worked out for you."
      actions={
        <Button onClick={save} disabled={pending || !dirty}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Save report
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="report-published">Report date</Label>
            <Input
              id="report-published"
              type="date"
              value={draft.published}
              aria-describedby="report-published-hint"
              onChange={(event) => set("published", event.target.value)}
            />
            <p id="report-published-hint" className="text-xs text-muted-foreground">
              “Published …” on the page. Its month is the report’s place in the growth journal.
            </p>
          </div>
          {FIELDS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`report-${field.key}`}>{field.label}</Label>
              <Input
                id={`report-${field.key}`}
                type="number"
                inputMode={field.step ? "decimal" : "numeric"}
                min={field.min}
                max={field.max}
                step={field.step ?? "1"}
                className="tabular-nums"
                value={draft[field.key]}
                aria-describedby={`report-${field.key}-hint`}
                onChange={(event) => set(field.key, event.target.value)}
              />
              <p id={`report-${field.key}-hint`} className="text-xs text-muted-foreground">
                {field.hint}
              </p>
            </div>
          ))}
        </div>
        <div className="rounded-xl border bg-background p-4 text-sm" aria-live="polite" data-testid="report-outcome">
          {result.ok ? (
            <>
              <p className="font-medium">The page will show</p>
              <ul className="mt-1 space-y-1 text-muted-foreground">
                {result.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-danger">{result.error}</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          The growth journal shows one search report, the latest. Before you enter a new month, add a monthly update for the month before it, so its results stay in the journal.
        </p>
      </div>
    </AdminSection>
  );
}
