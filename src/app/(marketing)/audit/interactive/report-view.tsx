"use client";

/*
  eslint-disable @next/next/no-img-element --
  The preview is the audited site's own og:image, on a host not knowable ahead
  of time (see audit-result.tsx): next/image would need a wildcard remote.
*/
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Gauge,
  Info,
  Lock,
  MapPin,
  Printer,
  Search,
  Share2,
  Wrench,
  type LucideIcon,
  FileText,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AuditCategory } from "@/lib/audit/interactive/types";
import { trackAuditEvent } from "@/lib/audit/interactive/track";
import type { Severity } from "@/lib/audit/rules";
import type { InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import { plural } from "@/lib/i18n/format";

import type { Band, ReportView, ViewCategory, ViewFinding } from "./report-model";
import styles from "./report.module.css";

type Copy = InteractiveAuditCopy["report"];

/** The site's own frame, left out of the printed report (inline: a CSS module may not style elements it does not own). */
const PRINT_FRAME_CSS = "body header,body footer,body nav,#crisp-chatbox,[data-site-banner]{display:none!important}";

const CATEGORY_ICON: Record<AuditCategory, LucideIcon> = {
  technical: Settings2,
  onpage: Search,
  content: FileText,
  speed: Gauge,
  ai: Bot,
  local: MapPin,
};

const BAND_TEXT: Record<Band, string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  fair: "text-amber-600 dark:text-amber-400",
  poor: "text-red-600 dark:text-red-400",
};

const BAND_STROKE: Record<Band, string> = {
  good: "stroke-emerald-500",
  fair: "stroke-amber-500",
  poor: "stroke-red-500",
};

const BAND_BAR: Record<Band, string> = {
  good: "bg-emerald-500",
  fair: "bg-amber-500",
  poor: "bg-red-500",
};

const SEVERITY_CHIP: Record<Severity, string> = {
  critical: "bg-destructive/10 text-destructive",
  warning: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
};

const SEVERITY_DOT: Record<Severity, string> = {
  critical: "bg-destructive",
  warning: "bg-amber-500",
  info: "bg-blue-500",
};

const SEVERITIES: Severity[] = ["critical", "warning", "info"];

const noSubscription = () => () => {};

/**
 * Brings an area's findings into view once it opens. On a phone the six cards
 * stack one above the other and the panel opens below all of them, so a tap
 * seemed to do nothing (live test, 15 Dec). Scrolls only when the panel's top
 * is not already on screen, and without animation for reduced motion.
 */
function revealPanel(panelId: string) {
  window.requestAnimationFrame(() => {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    const top = panel.getBoundingClientRect().top;
    if (top >= 0 && top <= window.innerHeight * 0.6) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  });
}

/** The overall score as a dial, with its words for screen readers. */
export function ScoreDial({ score, band, label, outOf, bandLabel }: { score: number; band: Band; label: string; outOf: string; bandLabel: string }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  // Three quarters of a circle: a dial, not a ring.
  const track = circumference * 0.75;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * track;
  return (
    <div className="relative flex size-36 shrink-0 items-center justify-center" role="img" aria-label={`${label} (${bandLabel})`}>
      <svg className="absolute size-36 rotate-[135deg]" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={radius} className="fill-none stroke-muted" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${track} ${circumference}`} />
        <circle
          cx="60"
          cy="60"
          r={radius}
          className={`fill-none ${BAND_STROKE[band]} ${styles.dialArc}`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
        />
      </svg>
      <div className="text-center" aria-hidden="true">
        <div className={`text-4xl font-semibold tabular-nums ${BAND_TEXT[band]}`}>{score}</div>
        <div className="text-xs text-muted-foreground">{outOf}</div>
        <div className={`mt-0.5 text-xs font-semibold ${BAND_TEXT[band]}`}>{bandLabel}</div>
      </div>
    </div>
  );
}

/** Counts per severity, in words (report-model.ts countLabel). Spans, not a list: it sits inside the area's button, which allows phrasing content only. */
function SeverityCounts({ counts, labels }: { counts: Record<Severity, number>; labels: Record<Severity, string> }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {SEVERITIES.map((severity) => (
        <span
          key={severity}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${counts[severity] > 0 ? SEVERITY_CHIP[severity] : "bg-muted text-muted-foreground"}`}
        >
          <span aria-hidden="true" className={`size-1.5 rounded-full ${counts[severity] > 0 ? SEVERITY_DOT[severity] : "bg-muted-foreground/40"}`} />
          {labels[severity]}
        </span>
      ))}
    </span>
  );
}

function FindingCard({ finding, category, domain, t }: { finding: ViewFinding; category: AuditCategory; domain: string; t: Copy }) {
  return (
    <li className={`${styles.card} rounded-xl border bg-card p-4`} data-finding={finding.key}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${SEVERITY_CHIP[finding.severity]}`}>
          {finding.severity === "critical" ? <AlertTriangle className="size-3" aria-hidden="true" /> : <Info className="size-3" aria-hidden="true" />}
          {t.severity[finding.severity]}
        </span>
        <h4 className="text-sm font-semibold">{finding.label}</h4>
        {finding.pageCount > 1 ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{plural(t.pageCount, finding.pageCount)}</span>
        ) : null}
      </div>
      {finding.detail ? <p className="mt-1.5 text-sm text-muted-foreground">{finding.detail}</p> : null}
      {finding.paths.length > 0 ? (
        <ul className="mt-2 space-y-0.5">
          {finding.paths.map((path) => (
            <li key={path} className="truncate font-mono text-xs text-muted-foreground">
              {path}
            </li>
          ))}
          {finding.more > 0 ? <li className="text-xs text-muted-foreground">{t.andMore.replace("{count}", String(finding.more))}</li> : null}
        </ul>
      ) : null}
      {finding.fix ? (
        <div className="mt-3 rounded-lg border-l-2 border-primary/40 bg-primary/[0.04] px-3 py-2 text-sm">
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">{t.howToFix}</p>
          <p className="mt-0.5">
            {finding.fix}
            {finding.effort ? <span className="ml-1 text-xs text-muted-foreground">({finding.effort})</span> : null}
          </p>
        </div>
      ) : null}
      <Link
        prefetch={false}
        href={finding.fixHref}
        onClick={() => trackAuditEvent("audit_fix_click", { domain, category })}
        className={`${styles.noPrint} mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline`}
      >
        <Wrench className="size-3.5" aria-hidden="true" />
        {t.fixCta}
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** A locked finding: placeholder bars under a veil, and a real button. No text of the finding exists here. */
function LockedCard({ severity, t, onUnlock }: { severity: Severity; t: Copy; onUnlock: () => void }) {
  return (
    <li className={`${styles.locked} ${styles.card} rounded-xl border bg-card p-4`} data-locked="true">
      <div className={styles.lockedBars} aria-hidden="true">
        <div className="flex items-center gap-2">
          <i className={`block size-2 shrink-0 rounded-full ${SEVERITY_DOT[severity]}`} />
          <span style={{ width: "45%" }} />
        </div>
        <span className="mt-3" style={{ width: "90%" }} />
        <span className="mt-2" style={{ width: "70%" }} />
      </div>
      <div className={styles.lockedOverlay}>
        <button
          type="button"
          onClick={onUnlock}
          className={`${styles.noPrint} inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-sm font-semibold text-background shadow-sm hover:opacity-90`}
          aria-label={`${t.unlock}: ${t.lockedFinding} (${t.severity[severity]})`}
        >
          <Lock className="size-3.5" aria-hidden="true" />
          {t.unlock}
        </button>
      </div>
    </li>
  );
}

function CategoryPanel({
  category,
  open,
  panelId,
  view,
  t,
  onUnlock,
}: {
  category: ViewCategory;
  open: boolean;
  panelId: string;
  view: ReportView;
  t: Copy;
  onUnlock: () => void;
}) {
  const Icon = CATEGORY_ICON[category.id];
  const empty = category.findings.length === 0 && category.locked.length === 0;
  return (
    <section id={panelId} className={`${styles.panel} mt-4 scroll-mt-24 rounded-2xl border bg-muted/20 p-4 sm:p-5`} data-open={open ? "true" : "false"} data-category={category.id} aria-label={category.name}>
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="size-4 text-primary" aria-hidden="true" />
        {category.name}
        {category.score !== null ? <span className={`ml-auto text-base tabular-nums ${BAND_TEXT[category.band!]}`}>{category.score}/100</span> : null}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">{category.about}</p>

      {category.id === "speed" ? (
        view.speed.available ? (
          <div className="mt-4">
            <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {view.speed.metrics.map((metric) => (
                <div key={metric.label} className="rounded-lg border bg-card px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{metric.label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{metric.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">{view.speed.measured}</p>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed bg-card px-4 py-3" data-speed="unavailable">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Gauge className="size-4 text-muted-foreground" aria-hidden="true" />
              {t.speedUnavailableTitle}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{t.speedUnavailableBody}</p>
          </div>
        )
      ) : null}

      {category.id === "ai" ? (
        <dl className="mt-4 grid gap-2 sm:grid-cols-3" aria-label={t.ai.title}>
          <div className="rounded-lg border bg-card px-3 py-2">
            <dt className="text-xs text-muted-foreground">{t.ai.crawlers}</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {view.ai.allowed}/{view.ai.total}
            </dd>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2">
            <dt className="text-xs text-muted-foreground">{t.ai.llms}</dt>
            <dd className="text-lg font-semibold">{view.ai.llms ? t.ai.yes : t.ai.no}</dd>
          </div>
          <div className="rounded-lg border bg-card px-3 py-2">
            <dt className="text-xs text-muted-foreground">{t.ai.schema}</dt>
            <dd className="truncate text-sm font-semibold">{view.ai.schemaTypes.length > 0 ? view.ai.schemaTypes.join(", ") : t.ai.none}</dd>
          </div>
        </dl>
      ) : null}

      {empty ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <Check className="size-4" aria-hidden="true" />
          {t.noFindings}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {category.findings.map((finding) => (
            <FindingCard key={finding.key} finding={finding} category={category.id} domain={view.domain} t={t} />
          ))}
          {category.locked.map((locked) => (
            <LockedCard key={locked.key} severity={locked.severity} t={t} onUnlock={onUnlock} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The interactive audit's report (Dec 12 ticket): the overall dial, a card
 * per area with its own score and counts, the chosen area's findings, locked
 * findings with an Unlock button, sharing and - on a paid plan - the printed
 * (PDF) report. Receives only what this visitor may see (report-model.ts).
 */
export function InteractiveReportView({ view, t }: { view: ReportView; t: Copy }) {
  const id = useId();
  const firstWithFindings = view.categories.find((category) => category.findings.length + category.locked.length > 0)?.id ?? view.categories[0]?.id ?? "technical";
  const [open, setOpen] = useState<AuditCategory>(firstWithFindings);
  const [dialog, setDialog] = useState(false);
  const [copied, setCopied] = useState(false);
  // The site's own address, known only in the browser (the server renders the path alone).
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => "");

  const shareUrl = `${origin}${view.path}`;

  const unlock = (source: string) => {
    trackAuditEvent("audit_unlock_click", { domain: view.domain, source, viewer: view.viewer });
    setDialog(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      trackAuditEvent("audit_share_copy", { domain: view.domain });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard refused: the address stays selectable in the field.
    }
  };

  const anonymous = view.viewer === "anonymous";

  return (
    <div className={`${styles.report} space-y-8`} data-viewer={view.viewer}>
      {view.canPrint ? <style media="print">{PRINT_FRAME_CSS}</style> : null}
      <p className={`${styles.printOnly} text-sm font-semibold text-primary`}>{t.printBrand}</p>

      {/* The header: whose report, and the overall dial. */}
      <section className={`${styles.card} rounded-2xl border bg-card p-5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.25)] sm:p-7`}>
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {view.previewImage ? (
            <div className="hidden size-20 shrink-0 overflow-hidden rounded-xl border sm:block">
              <img src={view.previewImage} alt="" className="size-full object-cover" />
            </div>
          ) : null}
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{t.eyebrow}</p>
            <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{view.siteName}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {view.domain} · {view.checked} · {view.pages}
            </p>
            <p className="mt-3 text-sm text-pretty">{t.bandText[view.band]}</p>
            {view.notAssessed ? <p className="mt-2 text-xs text-muted-foreground">{t.notAssessed.replace("{list}", view.notAssessed)}</p> : null}
          </div>
          <ScoreDial score={view.overall} band={view.band} label={t.dialLabel.replace("{score}", String(view.overall))} outOf={t.outOf} bandLabel={t.bands[view.band]} />
        </div>

        <div className={`${styles.noPrint} mt-5 flex flex-wrap items-center justify-center gap-2 border-t pt-4 sm:justify-start`}>
          <button type="button" onClick={copyLink} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted">
            {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Share2 className="size-3.5" aria-hidden="true" />}
            {copied ? t.share.copied : t.share.copy}
          </button>
          {view.canPrint ? (
            <button
              type="button"
              onClick={() => {
                trackAuditEvent("audit_print", { domain: view.domain });
                window.print();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              {t.print}
            </button>
          ) : null}
          <Link prefetch={false} href={view.checkAnotherHref} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            {t.checkAnother}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* What is still locked, with one button for all of it. */}
      {view.lockedTotal > 0 ? (
        <div className={`${styles.noPrint} flex flex-col items-start gap-3 rounded-2xl border border-primary/30 bg-primary/[0.05] p-4 sm:flex-row sm:items-center sm:p-5`} data-locked-total={view.lockedTotal}>
          <Lock className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="flex-1 text-sm font-medium">{plural(t.lockedSummary, view.lockedTotal)}</p>
          <button type="button" onClick={() => unlock("banner")} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            {t.unlockAll}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : view.unlocked ? (
        <p className={`${styles.noPrint} text-center text-sm text-muted-foreground`}>{t.unlockedNote}</p>
      ) : null}

      {/* The areas: a card each, the chosen one's findings below. */}
      <section aria-labelledby={`${id}-areas`}>
        <h3 id={`${id}-areas`} className="text-xl font-semibold tracking-tight">
          {t.categoriesTitle}
        </h3>
        <p className={`${styles.noPrint} mt-1 text-sm text-muted-foreground`}>{t.categoriesIntro}</p>

        <ul className={`${styles.noPrint} mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3`}>
          {view.categories.map((category) => {
            const Icon = CATEGORY_ICON[category.id];
            const isOpen = open === category.id;
            const total = category.findings.length + category.locked.length;
            return (
              <li key={category.id} data-category-card={category.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`${id}-panel-${category.id}`}
                  onClick={() => {
                    setOpen(category.id);
                    revealPanel(`${id}-panel-${category.id}`);
                    trackAuditEvent("audit_category_open", { domain: view.domain, category: category.id });
                  }}
                  className={`flex h-full w-full flex-col rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary/40 ${isOpen ? "border-primary/60 ring-2 ring-primary/15" : ""}`}
                >
                  <span className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="font-semibold">{category.name}</span>
                    <span className={`ml-auto text-xl font-semibold tabular-nums ${category.band ? BAND_TEXT[category.band] : "text-muted-foreground"}`}>
                      {category.score === null ? <span className="text-xs font-medium">{t.notScored}</span> : category.score}
                    </span>
                  </span>
                  <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    {category.score !== null && category.band ? (
                      <span className={`block h-full rounded-full ${BAND_BAR[category.band]}`} style={{ width: `${category.score}%` }} />
                    ) : null}
                  </span>
                  <span className="mt-2 block text-xs text-muted-foreground">{category.about}</span>
                  <span className="mt-3 block">
                    <SeverityCounts counts={category.counts} labels={category.countLabels} />
                  </span>
                  {/* mt-auto: the cards of a row line up their links, whatever their text's length. */}
                  <span className="mt-auto flex items-center gap-1 pt-3 text-sm font-medium text-primary">
                    {isOpen ? t.hideFindings : total === 0 ? t.showDetails : t.showFindings.replace("{count}", String(total))}
                    <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {view.categories.map((category) => (
          <CategoryPanel
            key={category.id}
            category={category}
            open={open === category.id}
            panelId={`${id}-panel-${category.id}`}
            view={view}
            t={t}
            onUnlock={() => unlock(category.id)}
          />
        ))}
      </section>

      {/* Sharing: the address is the report. */}
      <section className={`${styles.noPrint} rounded-2xl border bg-card p-5`} aria-labelledby={`${id}-share`}>
        <h3 id={`${id}-share`} className="flex items-center gap-2 font-semibold">
          <Share2 className="size-4 text-primary" aria-hidden="true" />
          {t.share.title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{t.share.body}</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor={`${id}-url`} className="sr-only">
            {t.share.label}
          </label>
          <input
            id={`${id}-url`}
            readOnly
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 font-mono text-xs"
          />
          <button type="button" onClick={copyLink} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? t.share.copied : t.share.copy}
          </button>
        </div>
      </section>

      <p className={`${styles.printOnly} text-center text-xs text-muted-foreground`}>{t.printFooter}</p>

      {/* The unlock dialog: sign-up for a visitor, the plans for a signed-in Free account. */}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent closeLabel={t.dialog.close}>
          <DialogHeader>
            <DialogTitle>{anonymous ? t.dialog.anonTitle : t.dialog.freeTitle}</DialogTitle>
            <DialogDescription>{(anonymous ? t.dialog.anonBody : t.dialog.freeBody).replace("{domain}", view.domain)}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            {t.dialog.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {perk}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <button type="button" onClick={() => setDialog(false)} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">
              {t.dialog.close}
            </button>
            <Link prefetch={false} href={view.unlockHref} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              {anonymous ? t.dialog.anonCta : t.dialog.freeCta}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
