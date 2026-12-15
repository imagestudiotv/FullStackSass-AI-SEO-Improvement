"use client";

import { ArrowRight, CalendarClock, Check, MessageCircle, ScanSearch, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { ProofFacts, ProofPicture } from "@/components/opportunities/proof-view";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/i18n/config";
import type { ImprovementsCopy } from "@/lib/i18n/dec12-s4";
import { format, formatDate, formatNumber, plural } from "@/lib/i18n/format";
import type { ProofCopy } from "@/lib/i18n/improvement-proof";
import {
  askAboutOpportunity,
  dismissOpportunity,
  markOpportunityViewed,
  remindOpportunityLater,
  requestCustomImprovement,
  wantOpportunity,
} from "@/lib/opportunities/actions";
import { hasPreview, improvementsHref, type OpportunityView } from "@/lib/opportunities/shared";
import { cn } from "@/lib/utils";

/**
 * The in-app Website improvements page (12 Dec ticket; Daniel: "Registered
 * people must absolutely NOT leave the dashboard ... it works similar to the
 * website creation dashboard"). Every problem found, the biggest first; the
 * chosen one in full (15 Dec: no before/after): the proof from their own
 * website, how we fix it and how it will look, the price when the team set
 * one, and "I want this on my website", which opens the project's
 * conversation in the app. Below: a custom request.
 */

type Props = {
  websiteId: string;
  domain: string;
  locale: Locale;
  copy: ImprovementsCopy;
  proofCopy: ProofCopy;
  selected: OpportunityView | null;
  /** The new section on its own page, when its picture could not be made. */
  previewHtml: string | null;
  /** Every problem found, the biggest first, the requested ones last; `selected` is one of them. */
  found: OpportunityView[];
  /** The owner may answer; an invited editor or viewer only reads. */
  canAct: boolean;
};

/** Where a chosen problem opens: on a phone the list is above it. */
const DETAIL_ID = "improvement";

export function ImprovementsApp({ websiteId, domain, locale, copy, proofCopy, selected, previewHtml, found, canAct }: Props) {
  const p = copy.page;
  return (
    <div className="space-y-6" data-improvements-page>
      <header className="flex flex-col gap-1">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase">{p.eyebrow}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{p.title}</h1>
        <p className="text-sm text-muted-foreground">{format(p.description, { domain })}</p>
      </header>

      {!canAct && !selected ? (
        <p className="rounded-xl border bg-card px-6 py-8 text-center text-sm text-muted-foreground" data-improvements-shared>
          {p.sharedSite}
        </p>
      ) : selected ? (
        <div className={cn("grid gap-6", found.length > 1 && "xl:grid-cols-[17.5rem_minmax(0,1fr)] xl:items-start")}>
          {found.length > 1 ? <FoundList websiteId={websiteId} domain={domain} copy={copy} proofCopy={proofCopy} found={found} selectedId={selected.id} /> : null}
          <Detail key={selected.id} opportunity={selected} previewHtml={previewHtml} domain={domain} locale={locale} copy={copy} proofCopy={proofCopy} canAct={canAct} />
        </div>
      ) : (
        <section className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-12 text-center" data-improvements-empty>
          <span className="mb-3 grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
            <ScanSearch className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold text-foreground">{p.emptyTitle}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{format(p.emptyBody, { domain })}</p>
        </section>
      )}

      {canAct ? <CustomRequest websiteId={websiteId} domain={domain} copy={copy} /> : selected ? <p className="text-sm text-muted-foreground">{p.sharedSite}</p> : null}
    </div>
  );
}

/** Every problem found: beside the chosen one on a wide screen, above it on a narrower one. */
function FoundList({ websiteId, domain, copy, proofCopy, found, selectedId }: { websiteId: string; domain: string; copy: ImprovementsCopy; proofCopy: ProofCopy; found: OpportunityView[]; selectedId: string }) {
  const openCount = found.filter((item) => item.status !== "requested").length;
  return (
    <nav aria-labelledby="found-problems" className="min-w-0 rounded-xl border bg-card p-3 shadow-sm xl:sticky xl:top-4" data-found-problems>
      <div className="px-2 pt-1 pb-3">
        <h2 id="found-problems" className="text-base leading-snug font-semibold break-words text-foreground">
          {plural(proofCopy.listTitle, found.length, { domain })}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{proofCopy.listHelp}</p>
      </div>
      <ol className="grid gap-1 md:grid-cols-2 xl:grid-cols-1">
        {found.map((item, index) => {
          const current = item.id === selectedId;
          const requested = item.status === "requested";
          return (
            <li key={item.id} className="min-w-0">
              <Link
                href={`${improvementsHref(websiteId, item.id)}#${DETAIL_ID}`}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "flex h-full items-start gap-3 rounded-lg border px-2.5 py-2 transition-colors",
                  current ? "border-primary/40 bg-orange-50 dark:bg-primary/15" : "border-transparent hover:bg-accent/60",
                )}
              >
                <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums", current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-medium text-foreground">{copy.kinds[item.kind]}</span>
                    {index === 0 && openCount > 0 ? <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-medium text-primary dark:bg-primary/20">{proofCopy.biggest}</span> : null}
                    {requested ? <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{proofCopy.asked}</span> : null}
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground xl:line-clamp-2">{item.headline}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Detail({
  opportunity,
  previewHtml,
  domain,
  locale,
  copy,
  proofCopy,
  canAct,
}: {
  opportunity: OpportunityView;
  previewHtml: string | null;
  domain: string;
  locale: Locale;
  copy: ImprovementsCopy;
  proofCopy: ProofCopy;
  canAct: boolean;
}) {
  const p = copy.page;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const viewed = useRef(false);
  const requested = opportunity.status === "requested";

  useEffect(() => {
    if (viewed.current || !canAct) return;
    viewed.current = true;
    void markOpportunityViewed(opportunity.id).catch(() => undefined);
  }, [opportunity.id, canAct]);

  function run(action: () => Promise<{ ok: true; href?: string } | { ok: false; error: string }>, done?: string) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (done) toast.success(done);
      if (result.href) router.push(result.href);
      else router.refresh();
    });
  }

  const { proof, proofPicture, preview } = opportunity;
  // Without its picture, the new section on its own page (only for a fix there is something to see of).
  const previewFrame = !preview && hasPreview(opportunity.kind) ? previewHtml : null;
  const phonePreview = preview?.device === "mobile";
  const price = opportunity.price
    ? opportunity.price.days
      ? format(p.priceDays, { price: formatNumber(opportunity.price.euros, locale), days: opportunity.price.days })
      : format(p.price, { price: formatNumber(opportunity.price.euros, locale) })
    : null;

  return (
    <article id={DETAIL_ID} className="min-w-0 scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-sm" data-opportunity={opportunity.id} aria-labelledby="opportunity-headline">
      <div className="flex items-start gap-4 border-b bg-gradient-to-br from-orange-50 via-card to-card p-5 sm:p-6 dark:from-primary/10">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-orange-200 bg-orange-100 text-primary dark:border-primary/30 dark:bg-primary/15">
          <Sparkles className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">{copy.kinds[opportunity.kind]}</span>
            <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-medium text-primary dark:bg-primary/15">
              {format(p.found, { date: formatDate(opportunity.detectedAt, locale, { day: "numeric", month: "long", year: "numeric" }) })}
            </span>
          </div>
          <h2 id="opportunity-headline" className="mt-1 text-xl leading-snug font-semibold text-foreground sm:text-2xl">
            {opportunity.headline}
          </h2>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {p.page}: {opportunity.pageUrl}
          </p>
        </div>
      </div>

      <section aria-labelledby="improvement-proof" className="p-5 sm:p-6" data-improvement-proof>
        <div className={cn("grid gap-6", proofPicture && (proofPicture.device === "mobile" ? "md:grid-cols-[minmax(0,1fr)_260px]" : "md:grid-cols-2"))}>
          <div className="min-w-0 space-y-4">
            <h3 id="improvement-proof" className="text-base font-semibold text-foreground">
              {proofCopy.title}
            </h3>
            <p className="text-sm leading-relaxed text-foreground">{opportunity.problem}</p>
            {proof ? <ProofFacts proof={proof} copy={proofCopy} locale={locale} /> : null}
          </div>
          {proofPicture ? <ProofPicture picture={proofPicture} domain={domain} date={opportunity.detectedAt} copy={proofCopy} locale={locale} /> : null}
        </div>
      </section>

      <section aria-labelledby="improvement-fix" className="border-t p-5 sm:p-6" data-improvement-fix>
        <div className={cn("grid gap-6", preview && phonePreview ? "md:grid-cols-[minmax(0,1fr)_260px]" : preview || previewFrame ? "lg:grid-cols-2" : null)}>
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <h3 id="improvement-fix" className="text-base font-semibold text-foreground">
                {proofCopy.fixTitle}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">{opportunity.solution}</p>
            </div>
            {opportunity.benefits.length ? (
              <div>
                <h4 className="text-sm font-semibold text-foreground">{p.benefits}</h4>
                <ul className="mt-2 space-y-2">
                  {opportunity.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2 text-sm text-foreground">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                        <Check className="size-3.5" aria-hidden="true" />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {price || requested || canAct || error ? (
              <div className="max-w-xl space-y-3 rounded-xl border bg-muted/40 p-4">
                {price ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-foreground" data-opportunity-price>
                    <CalendarClock className="size-4 text-primary" aria-hidden="true" />
                    {price}
                  </p>
                ) : null}
                {requested ? (
                  <>
                    <p className="text-sm text-muted-foreground">{p.requested}</p>
                    {opportunity.projectId ? (
                      <Button asChild size="lg" className="w-full">
                        <Link href={`/website-projects?project=${encodeURIComponent(opportunity.projectId)}`}>
                          <MessageCircle data-icon="inline-start" aria-hidden="true" />
                          {p.openConversation}
                        </Link>
                      </Button>
                    ) : null}
                  </>
                ) : canAct ? (
                  <>
                    <Button type="button" size="lg" className="h-auto min-h-11 w-full py-2 text-base font-semibold whitespace-normal" disabled={pending} onClick={() => run(() => wantOpportunity(opportunity.id))}>
                      {pending ? p.opening : opportunity.cta?.trim() || p.primary}
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </Button>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="lg" className="flex-1" disabled={pending} aria-expanded={asking} onClick={() => setAsking((open) => !open)}>
                        <MessageCircle data-icon="inline-start" aria-hidden="true" />
                        {p.ask}
                      </Button>
                      <Button type="button" variant="ghost" size="lg" className="flex-1" disabled={pending} onClick={() => run(() => remindOpportunityLater(opportunity.id), copy.card.remindedToast)}>
                        {p.remind}
                      </Button>
                    </div>
                    {asking ? (
                      <form
                        className="space-y-2"
                        onSubmit={(event: FormEvent) => {
                          event.preventDefault();
                          run(() => askAboutOpportunity(opportunity.id, question));
                        }}
                      >
                        <p className="text-sm font-medium text-foreground">{p.askTitle}</p>
                        <p className="text-xs text-muted-foreground">{p.askBody}</p>
                        <label htmlFor="opportunity-question" className="sr-only">
                          {p.askTitle}
                        </label>
                        <Textarea id="opportunity-question" required minLength={2} maxLength={4000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={p.askPlaceholder} />
                        <div className="flex justify-end gap-2">
                          <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
                            {p.cancel}
                          </Button>
                          <Button type="submit" disabled={pending || question.trim().length < 2}>
                            {p.askSend}
                          </Button>
                        </div>
                      </form>
                    ) : null}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <button type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" disabled={pending} onClick={() => run(() => dismissOpportunity(opportunity.id), copy.card.dismissedToast)}>
                        {p.dismiss}
                      </button>
                      <button
                        type="button"
                        className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        disabled={pending}
                        onClick={() => {
                          // Not undone from here: ask first.
                          if (!window.confirm(format(p.stopAllConfirm, { domain }))) return;
                          run(() => dismissOpportunity(opportunity.id, { all: true }), copy.card.dismissedToast);
                        }}
                      >
                        {p.stopAll}
                      </button>
                    </div>
                  </>
                ) : null}
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          {preview || previewFrame ? (
            <div className="min-w-0" data-improvement-look>
              <h4 className="mb-2 text-sm font-semibold text-foreground">{proofCopy.lookTitle}</h4>
              {preview ? (
                <div className={cn("overflow-hidden rounded-xl border bg-muted shadow-sm", phonePreview && "mx-auto max-w-[260px]")} style={{ aspectRatio: phonePreview ? "390 / 844" : "1440 / 900" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture */}
                  <img src={preview.src} alt={p.previewOnly} className="size-full object-cover object-top" />
                </div>
              ) : (
                // No picture: the new section on its own page, sandboxed (no scripts).
                <iframe title={p.previewOnly} sandbox="" srcDoc={previewFrame ?? ""} className="h-[420px] w-full rounded-xl border bg-white shadow-sm" data-preview-frame />
              )}
              <p className="mt-2 text-xs text-muted-foreground">{p.previewOnly}</p>
            </div>
          ) : null}
        </div>
      </section>
    </article>
  );
}

function CustomRequest({ websiteId, domain, copy }: { websiteId: string; domain: string; copy: ImprovementsCopy }) {
  const p = copy.page;
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const requestKey = useRef<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    requestKey.current ??= crypto.randomUUID();
    const key = requestKey.current;
    start(async () => {
      const result = await requestCustomImprovement(websiteId, { requestKey: key, brief });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(result.href);
    });
  }

  return (
    <section aria-labelledby="custom-improvement" className="rounded-xl border bg-card p-5 sm:p-6" data-custom-improvement>
      <h2 id="custom-improvement" className="text-base font-semibold text-foreground">
        {p.customTitle}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{format(p.customBody, { domain })}</p>
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <label htmlFor="custom-brief" className="sr-only">
          {p.customName}
        </label>
        <Textarea id="custom-brief" required minLength={20} maxLength={4000} rows={3} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder={p.customPlaceholder} />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending || brief.trim().length < 20}>
          {pending ? p.opening : p.customSubmit}
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </Button>
      </form>
    </section>
  );
}
