import type { ReactNode } from "react";

import type { ArticleFormatCheck, FormatVerdict } from "@/lib/articles/format-record";
import type { FormatReview } from "@/lib/articles/format-plan";
import { formatDate, formatNumber } from "@/lib/i18n/format";

import { AdminSection } from "../../_ui/page";
import { AdminStatus, type StatusTone } from "../../_ui/status";

/**
 * The format plan and verdict of the article's last generation
 * (articles.format_check, migration 0101; lib/articles/format-record.ts),
 * and on the quality switch the business facts the writer was given and the
 * writer itself. Read-only: it explains why an article was held, it changes
 * nothing.
 */

const VERDICTS: Record<FormatVerdict, { tone: StatusTone; label: string; hint: string }> = {
  delivers: { tone: "success", label: "Delivers its format", hint: "The first draft passed the format check." },
  corrected: { tone: "success", label: "Delivered after one correction", hint: "The first draft missed its format; the one automatic correction passed the re-check." },
  held: { tone: "warning", label: "Held: format not delivered", hint: "Still missed its format after the one automatic correction, so it waits for a person." },
  not_checked: { tone: "neutral", label: "Not checked", hint: "The check could not run (unavailable, or the article was too long), so nothing was held." },
  guide: { tone: "neutral", label: "Plain guide", hint: "A plain guide has no special format to deliver, so nothing was checked." },
  no_format: { tone: "neutral", label: "No format chosen", hint: "The format could not be read from the search results; the article was written as before." },
};

const FORMAT_NAMES: Record<string, string> = {
  examples: "Examples",
  how_to: "How-to",
  comparison: "Comparison",
  review: "Review",
  explainer: "Explainer",
  local_service: "Local service",
  guide: "Guide",
};

const n = (value: number) => formatNumber(value, "en");
const dayAndTime = (value: string) =>
  `${formatDate(new Date(value), "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
const link = "rounded underline-offset-4 outline-none wrap-anywhere hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export function FormatCheckSection({ record }: { record: ArticleFormatCheck | null }) {
  if (!record) {
    return (
      <AdminSection title="Format check" description="From the last generation.">
        <p className="text-sm text-muted-foreground">
          Not recorded. Articles written before format checks were saved (migration 0101) show nothing here.
        </p>
      </AdminSection>
    );
  }
  const verdict = VERDICTS[record.verdict] ?? VERDICTS.not_checked;
  const plan = record.plan;
  return (
    <AdminSection title="Format check" description={`From the last generation, ${dayAndTime(record.checkedAt)}.`}>
      <dl className="grid gap-4 text-sm">
        <Row label="Verdict" hint={verdict.hint}>
          <AdminStatus tone={verdict.tone} label={verdict.label} />
        </Row>
        <Row label="Format plan">
          {plan ? (
            <>
              {FORMAT_NAMES[plan.format] ?? plan.format}
              {plan.minItems ? `, at least ${n(plan.minItems)} examples` : ""}
              <span className="text-muted-foreground">
                {" "}
                ({plan.fallback ? "chosen without Google's results" : plan.basis === "serp" ? `from ${n(plan.results)} search ${plan.results === 1 ? "result" : "results"}` : "from the keyword alone"})
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">None</span>
          )}
        </Row>
        {record.firstCheck ? <Row label="First check"><Review review={record.firstCheck} /></Row> : null}
        {record.corrected ? (
          <Row label="Correction">
            One automatic correction.{" "}
            {record.recheck ? <Review review={record.recheck} prefix="Re-check: " /> : <span>The re-check could not run.</span>}
          </Row>
        ) : null}
        {record.businessFacts ? (
          <Row
            label="Business facts"
            hint="Given to the writer from the facts sheet. Stated = its words and figures appear in the saved text (an estimate)."
          >
            {record.businessFacts.given.length === 0 ? (
              <span className="text-muted-foreground">None given (the facts sheet had none for this topic).</span>
            ) : (
              <>
                <span className="tabular-nums">
                  {n(record.businessFacts.mentioned.length)} of {n(record.businessFacts.given.length)} stated
                </span>
                <ul className="mt-1.5 grid gap-1.5">
                  {record.businessFacts.given.map((fact) => {
                    const stated = record.businessFacts!.mentioned.includes(fact.id);
                    return (
                      <li key={fact.id} className="min-w-0">
                        <AdminStatus tone={stated ? "success" : "neutral"} label={stated ? "Stated" : "Not used"} icon={null} className="mr-1.5 align-middle" />
                        {fact.text}
                        {fact.sourceUrl ? (
                          <>
                            {" "}
                            <a href={fact.sourceUrl} target="_blank" rel="noopener noreferrer" className={`${link} text-muted-foreground`}>
                              (source)
                            </a>
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Row>
        ) : null}
        {record.writer ? (
          <Row label="Writer" hint="This website is on the quality switch.">
            Outline {record.writer.outlineModel}, body {record.writer.bodyModel}.
            <span className="block text-muted-foreground">
              {record.writer.styleExamples.length === 0
                ? "No posts of the site's own were found as style examples."
                : `Style examples from ${n(record.writer.styleExamples.length)} of the site's own ${record.writer.styleExamples.length === 1 ? "post" : "posts"}:`}
            </span>
            {record.writer.styleExamples.length > 0 ? (
              <ul className="mt-1 grid gap-1">
                {record.writer.styleExamples.map((url) => (
                  <li key={url} className="min-w-0">
                    <a href={url} target="_blank" rel="noopener noreferrer" className={link}>
                      {url}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </Row>
        ) : null}
      </dl>
    </AdminSection>
  );
}

function Review({ review, prefix = "" }: { review: FormatReview; prefix?: string }) {
  const outcome = review.delivers ? "delivered" : "not delivered";
  return (
    <>
      <span>
        {prefix ? `${prefix}${outcome}` : `${outcome[0].toUpperCase()}${outcome.slice(1)}`}
        {review.items !== null ? <span className="tabular-nums">, {n(review.items)} examples</span> : null}.
      </span>
      {review.problems.length > 0 ? (
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
          {review.problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 wrap-anywhere">{children}</dd>
      {hint ? <dd className="mt-1 text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}
