"use client";

import { ArrowRight, CalendarClock, Check, Lightbulb, MessageCircle, Monitor, ScanSearch, Smartphone, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { CompareSlider } from "@/components/opportunities/compare-slider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/i18n/config";
import type { ImprovementsCopy } from "@/lib/i18n/dec12-s4";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import {
  askAboutOpportunity,
  dismissOpportunity,
  markOpportunityViewed,
  remindOpportunityLater,
  requestCustomImprovement,
  wantOpportunity,
} from "@/lib/opportunities/actions";
import { hasPhonePair, improvementsHref, MOBILE_KINDS, picturePair, type OpportunityView } from "@/lib/opportunities/shared";
import { cn } from "@/lib/utils";

/**
 * The in-app Website improvements page (12 Dec ticket; Daniel: "Registered
 * people must absolutely NOT leave the dashboard ... it works similar to the
 * website creation dashboard"). One improvement at a time: the real
 * screenshot with the spot marked, the before/after slider, what we noticed,
 * what we would do, three benefits, the price when the team set one, and
 * "I want this on my website", which opens the project's conversation in the
 * app. Below: other open improvements and a custom request.
 */

type Props = {
  websiteId: string;
  domain: string;
  locale: Locale;
  copy: ImprovementsCopy;
  selected: OpportunityView | null;
  /** The "after" section on its own page, when there is no "after" picture. */
  previewHtml: string | null;
  others: OpportunityView[];
  /** The owner may answer; an invited editor or viewer only reads. */
  canAct: boolean;
};

export function ImprovementsApp({ websiteId, domain, locale, copy, selected, previewHtml, others, canAct }: Props) {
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
        <Detail key={selected.id} opportunity={selected} previewHtml={previewHtml} domain={domain} locale={locale} copy={copy} canAct={canAct} />
      ) : (
        <section className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-12 text-center" data-improvements-empty>
          <span className="mb-3 grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
            <ScanSearch className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold text-foreground">{p.emptyTitle}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{format(p.emptyBody, { domain })}</p>
        </section>
      )}

      {selected ? (
        <section aria-labelledby="more-improvements" className="space-y-3">
          <h2 id="more-improvements" className="text-base font-semibold text-foreground">
            {format(p.more, { domain })}
          </h2>
          {others.length === 0 ? (
            <p className="text-sm text-muted-foreground">{p.moreEmpty}</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {others.map((item) => (
                <li key={item.id}>
                  <Link
                    href={improvementsHref(websiteId, item.id)}
                    className="group flex h-full flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
                  >
                    <span className="text-[11px] font-semibold tracking-wide text-primary uppercase">{copy.kinds[item.kind]}</span>
                    <span className="line-clamp-2 font-medium text-foreground">{item.headline}</span>
                    <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
                      {copy.card.cta}
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {canAct ? <CustomRequest websiteId={websiteId} domain={domain} copy={copy} /> : selected ? <p className="text-sm text-muted-foreground">{p.sharedSite}</p> : null}
    </div>
  );
}

function Detail({
  opportunity,
  previewHtml,
  domain,
  locale,
  copy,
  canAct,
}: {
  opportunity: OpportunityView;
  previewHtml: string | null;
  domain: string;
  locale: Locale;
  copy: ImprovementsCopy;
  canAct: boolean;
}) {
  const p = copy.page;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const viewed = useRef(false);
  const phoneKind = MOBILE_KINDS.includes(opportunity.kind);
  const [device, setDevice] = useState<"desktop" | "mobile">(phoneKind ? "mobile" : "desktop");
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

  // Each device compares its own pair (15 Dec): the phone frame never shows the desktop "after".
  // A desktop finding scanned before the phone pictures existed has no phone switch.
  const showToggle = hasPhonePair(opportunity);
  const { before, after } = picturePair(opportunity, device);
  const price = opportunity.price
    ? opportunity.price.days
      ? format(p.priceDays, { price: formatNumber(opportunity.price.euros, locale), days: opportunity.price.days })
      : format(p.price, { price: formatNumber(opportunity.price.euros, locale) })
    : null;

  return (
    <article className="overflow-hidden rounded-xl border bg-card shadow-sm" data-opportunity={opportunity.id} aria-labelledby="opportunity-headline">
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

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {showToggle ? (
            <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="group" aria-label={p.slider}>
              {(["desktop", "mobile"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={device === value}
                  onClick={() => setDevice(value)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    device === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {value === "desktop" ? <Monitor className="size-3.5" aria-hidden="true" /> : <Smartphone className="size-3.5" aria-hidden="true" />}
                  {value === "desktop" ? p.desktop : p.phone}
                </button>
              ))}
            </div>
          ) : null}
          <div className={cn(device === "mobile" && "mx-auto max-w-[340px]")}>
            {/* The other device's pair loads now, so the switch is instant (it showed the last device's picture, squeezed, while loading). */}
            {showToggle
              ? Object.values(picturePair(opportunity, device === "mobile" ? "desktop" : "mobile"))
                  .filter((src): src is string => Boolean(src))
                  // eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture, preloaded only
                  .map((src) => <img key={src} src={src} alt="" hidden aria-hidden="true" data-preload-picture="" />)
              : null}
            {before && after ? (
              <CompareSlider
                key={device}
                before={before}
                after={after}
                beforeLabel={p.beforeLabel}
                afterLabel={p.afterLabel}
                label={p.slider}
                hint={p.sliderHint}
                aspect={device === "mobile" ? "390 / 844" : "1440 / 900"}
              />
            ) : (
              <div className="space-y-3">
                {after || before ? (
                  <figure className="overflow-hidden rounded-xl border bg-muted shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture */}
                    <img src={(after ?? before) as string} alt={after ? p.previewOnly : p.beforeLabel} className="w-full object-cover object-top" />
                  </figure>
                ) : null}
                {/* No "after" picture: the new section on its own page, sandboxed (no scripts). */}
                {!after && previewHtml ? (
                  <iframe title={p.previewOnly} sandbox="" srcDoc={previewHtml} className="h-[420px] w-full rounded-xl border bg-white shadow-sm" data-preview-frame />
                ) : null}
              </div>
            )}
          </div>
          {before && after ? <p className="text-xs text-muted-foreground">{p.sliderHint}</p> : null}
        </div>

        <div className="flex flex-col gap-5">
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Lightbulb className="size-4 text-primary" aria-hidden="true" />
              {p.problem}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{opportunity.problem}</p>
          </section>
          <section>
            <h3 className="text-sm font-semibold text-foreground">{p.solution}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{opportunity.solution}</p>
          </section>
          {opportunity.benefits.length ? (
            <section>
              <h3 className="text-sm font-semibold text-foreground">{p.benefits}</h3>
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
            </section>
          ) : null}

          {price || requested || canAct || error ? (
            <div className="mt-auto space-y-3 rounded-xl border bg-muted/40 p-4">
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
                  <Button type="button" size="lg" className="h-11 w-full text-base font-semibold" disabled={pending} onClick={() => run(() => wantOpportunity(opportunity.id))}>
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
      </div>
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
