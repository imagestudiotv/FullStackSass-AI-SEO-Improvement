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
  CircleCheck,
  Copy,
  EyeOff,
  Gauge,
  Info,
  Lock,
  MapPin,
  Monitor,
  Printer,
  Search,
  Share2,
  Smartphone,
  Undo2,
  Wrench,
  type LucideIcon,
  FileText,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";

import { bandOf, estimateScore, FIRST_FIXES, inPlanOrder } from "@/lib/audit/interactive/plan";
import type { AuditCategory } from "@/lib/audit/interactive/types";
import { trackAuditEvent } from "@/lib/audit/interactive/track";
import type { Severity } from "@/lib/audit/rules";
import type { InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import { plural } from "@/lib/i18n/format";

import { useAside } from "./aside-store";
import { FirstFixes, FixPlan, LockedOverview, LockedRow, ScoreDial, type ExtraCopy } from "./plan-view";
import { GooglePreview, SharePreview } from "./previews";
import { BAND_BAR, BAND_TEXT, SEVERITY_CHIP, SEVERITY_DOT } from "./report-colours";
import type { ReportView, ViewCategory, ViewFinding } from "./report-model";
import styles from "./report.module.css";
import { UnlockDialog } from "./unlock-dialog";

type Copy = InteractiveAuditCopy["report"];

/**
 * Printed (saved as PDF), the page is the report alone: everything that is
 * not the report, part of it or around it is left out - header, footer, chat,
 * banners, whatever the site adds later. Inline, because a CSS module may not
 * style elements it does not own.
 */
const PRINT_FRAME_CSS =
  "body *:not([data-audit-report]):not([data-audit-report] *):not(:has([data-audit-report])){display:none!important}body *:has([data-audit-report]){padding:0!important;margin:0!important;max-width:none!important}";

const CATEGORY_ICON: Record<AuditCategory, LucideIcon> = {
  technical: Settings2,
  onpage: Search,
  content: FileText,
  speed: Gauge,
  ai: Bot,
  local: MapPin,
};

const SEVERITIES: Severity[] = ["critical", "warning", "info"];

/** Locked rows drawn per area before "and N more". */
const LOCKED_ROWS = 3;

const noSubscription = () => () => {};

const smoothness = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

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
    panel.scrollIntoView({ behavior: smoothness(), block: "start" });
  });
}

/** Moves to an element once React has drawn it: focus first, so the keyboard and screen readers follow. */
function goTo(elementId: string, scroll = true) {
  window.requestAnimationFrame(() => {
    const element = document.getElementById(elementId);
    if (!element) return;
    element.focus({ preventScroll: true });
    if (scroll) element.scrollIntoView({ behavior: smoothness(), block: "center" });
  });
}

/**
 * Night mode has light text: printed on white paper it would vanish. The page
 * turns light while it is printed, however printing was started, and back.
 */
function usePrintInDaylight() {
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains("dark");
      root.classList.remove("dark");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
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

/** How to fix one finding: the short version, then the steps and how to see that it worked. Printed, everything shows. */
function HowToFix({ finding, first, t, x }: { finding: ViewFinding; first: boolean; t: Copy; x: ExtraCopy }) {
  const id = useId();
  const [open, setOpen] = useState(first);
  if (!finding.fix && finding.steps.length === 0) return null;
  return (
    <div className="mt-3 rounded-lg border-l-2 border-primary/40 bg-primary/[0.04] px-3 py-2.5 text-sm">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-xs font-semibold tracking-wide text-primary uppercase">{t.howToFix}</span>
        <span className="text-xs text-muted-foreground">{finding.effort}</span>
      </p>
      {finding.fix ? <p className="mt-0.5">{finding.fix}</p> : null}
      {finding.steps.length > 0 ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
            className={`${styles.noPrint} mt-2 inline-flex items-center gap-1 font-semibold text-primary hover:underline`}
          >
            {open ? x.steps.hide : x.steps.show}
            <ChevronDown className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          <div id={id} className={styles.steps} data-open={open ? "true" : "false"}>
            <p className={`${styles.printOnly} mt-2 text-xs font-semibold`}>{x.steps.title}</p>
            <ol className="mt-2 space-y-2">
              {finding.steps.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary-strong tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 break-words">{step}</span>
                </li>
              ))}
            </ol>
            {finding.check ? (
              <p className="mt-3 flex items-start gap-2.5 border-t border-primary/15 pt-2.5">
                <CircleCheck className="mt-px size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="min-w-0 break-words">
                  <span className="block font-semibold">{x.steps.check}</span>
                  {finding.check}
                </span>
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function FindingCard({
  finding,
  first,
  elementId,
  domain,
  onAside,
  t,
  x,
}: {
  finding: ViewFinding;
  /** The area's first finding opens its steps. */
  first: boolean;
  elementId: string;
  domain: string;
  onAside: () => void;
  t: Copy;
  x: ExtraCopy;
}) {
  return (
    <li id={elementId} tabIndex={-1} className={`${styles.card} rounded-xl border bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/40`} data-finding={finding.key}>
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
      {finding.detail ? <p className="mt-1.5 text-sm break-words text-muted-foreground">{finding.detail}</p> : null}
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
      <HowToFix finding={finding} first={first} t={t} x={x} />
      <div className={`${styles.noPrint} mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2`}>
        <Link
          prefetch={false}
          href={finding.fixHref}
          onClick={() => trackAuditEvent("audit_fix_click", { domain, category: finding.category })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <Wrench className="size-3.5" aria-hidden="true" />
          {t.fixCta}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
        <button type="button" onClick={onAside} className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <EyeOff className="size-3.5" aria-hidden="true" />
          {x.aside.set}
        </button>
      </div>
    </li>
  );
}

/** An area's locked findings: their severity in words, their text as blurred bars, one button. */
function LockedStack({ category, t, x, onUnlock }: { category: ViewCategory; t: Copy; x: ExtraCopy; onUnlock: () => void }) {
  const total = category.locked.length;
  const shown = category.locked.slice(0, LOCKED_ROWS);
  return (
    <div className={`${styles.card} mt-3 overflow-hidden rounded-xl border border-dashed bg-card`} data-locked-area={category.id} data-locked-count={total}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="size-4 text-primary" aria-hidden="true" />
          {plural(x.locked.areaTitle, total)}
        </p>
        <button
          type="button"
          onClick={onUnlock}
          aria-label={`${t.unlock}: ${category.name}, ${plural(x.locked.areaTitle, total)}`}
          className={`${styles.noPrint} inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-sm font-semibold text-background hover:opacity-90`}
        >
          <Lock className="size-3.5" aria-hidden="true" />
          {t.unlock}
        </button>
      </div>
      <ul className={`${styles.noPrint} divide-y border-t`}>
        {shown.map((locked, index) => (
          <LockedRow key={locked.key} severity={locked.severity} index={index} t={t} />
        ))}
      </ul>
      {total > shown.length ? <p className={`${styles.noPrint} border-t px-4 py-2.5 text-xs text-muted-foreground`}>{plural(x.locked.more, total - shown.length)}</p> : null}
    </div>
  );
}

/** The speed test's figures, the phone and the computer side by side when both were measured. */
function SpeedTable({ speed, t, x }: { speed: Extract<ReportView["speed"], { available: true }>; t: Copy; x: ExtraCopy }) {
  return (
    <div className="mt-4">
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <td />
              {speed.columns.map((column) => {
                const Icon = column.device === "phone" ? Smartphone : Monitor;
                return (
                  <th key={column.device} scope="col" className="px-3 py-2.5 text-left font-semibold" data-speed-column={column.device}>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                      {x.speed[column.device]}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <th scope="row" className="px-3 py-2.5 text-left font-normal text-muted-foreground">
                {t.speedMetrics.performance}
              </th>
              {speed.columns.map((column) => (
                <td key={column.device} className="px-3 py-2.5">
                  <span className={`text-lg font-semibold tabular-nums ${BAND_TEXT[column.band]}`}>{column.score}/100</span>
                  <span className="mt-1 block h-1.5 max-w-40 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span className={`block h-full rounded-full ${BAND_BAR[column.band]}`} style={{ width: `${column.score}%` }} />
                  </span>
                </td>
              ))}
            </tr>
            {speed.rows.map((label, row) =>
              speed.columns.some((column) => column.values[row] !== null) ? (
                <tr key={label} className="border-b last:border-b-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">
                    {label}
                  </th>
                  {speed.columns.map((column) => (
                    <td key={column.device} className="px-3 py-2 font-semibold tabular-nums">
                      {column.values[row] ?? "–"}
                    </td>
                  ))}
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{speed.measured}</p>
    </div>
  );
}

function CategoryPanel({
  category,
  open,
  panelId,
  view,
  aside,
  findingId,
  onAside,
  onBack,
  onUnlock,
  t,
  x,
}: {
  category: ViewCategory;
  open: boolean;
  panelId: string;
  view: ReportView;
  /** Finding types set aside by this reader. */
  aside: string[];
  findingId: (key: string) => string;
  onAside: (finding: ViewFinding) => void;
  onBack: (finding: ViewFinding) => void;
  onUnlock: () => void;
  t: Copy;
  x: ExtraCopy;
}) {
  const Icon = CATEGORY_ICON[category.id];
  const listed = category.findings.filter((finding) => !aside.includes(finding.key));
  const putAside = category.findings.filter((finding) => aside.includes(finding.key));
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
          <SpeedTable speed={view.speed} t={t} x={x} />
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
      ) : null}
      {listed.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {listed.map((finding, index) => (
            <FindingCard key={finding.key} finding={finding} first={index === 0} elementId={findingId(finding.key)} domain={view.domain} onAside={() => onAside(finding)} t={t} x={x} />
          ))}
        </ul>
      ) : null}
      {category.locked.length > 0 ? <LockedStack category={category} t={t} x={x} onUnlock={onUnlock} /> : null}

      {putAside.length > 0 ? (
        <div className={`${styles.noPrint} mt-4 rounded-xl border border-dashed p-4`} data-aside={putAside.length}>
          <h4 className="flex items-center gap-2 text-sm font-semibold">
            <EyeOff className="size-4 text-muted-foreground" aria-hidden="true" />
            {x.aside.title.replace("{count}", String(putAside.length))}
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">{x.aside.note}</p>
          <ul className="mt-2 divide-y">
            {putAside.map((finding) => (
              <li key={finding.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0 text-muted-foreground">{finding.label}</span>
                <button
                  id={`${findingId(finding.key)}-back`}
                  type="button"
                  onClick={() => onBack(finding)}
                  aria-label={`${x.aside.back}: ${finding.label}`}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
                >
                  <Undo2 className="size-3.5" aria-hidden="true" />
                  {x.aside.back}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/**
 * The interactive audit's report (Dec 12 ticket, made more engaging on 16
 * Dec): the score now and after the first fixes, what is still locked, the
 * fix-first plan, a card per area with its own score, the chosen area's
 * findings with their steps, the homepage as Google and shared links show it,
 * sharing, and a clean PDF. Receives only what this visitor may see
 * (report-model.ts).
 */
export function InteractiveReportView({ view, t, x }: { view: ReportView; t: Copy; x: ExtraCopy }) {
  const id = useId();
  const firstWithFindings = view.categories.find((category) => category.findings.length + category.locked.length > 0)?.id ?? view.categories[0]?.id ?? "technical";
  const [open, setOpen] = useState<AuditCategory>(firstWithFindings);
  const [dialog, setDialog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState("");
  const [aside, setAside] = useAside(view.domain);
  // The site's own address, known only in the browser (the server renders the path alone).
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => "");
  usePrintInDaylight();

  const all = view.categories.flatMap((category) => category.findings);
  const planned = inPlanOrder(all.filter((finding) => !aside.includes(finding.key)));
  const asideCount = all.length - planned.length;
  const firstFixes = planned.slice(0, FIRST_FIXES);
  // The second dial only where fixing something really moves the score.
  const canEstimate = view.scoreBase !== null && estimateScore(view.scoreBase, firstFixes) > view.overall;
  const ticked = firstFixes.filter((finding) => !skipped.has(finding.key));
  const estimate = view.scoreBase && canEstimate ? estimateScore(view.scoreBase, ticked) : null;
  const gain = estimate === null ? 0 : estimate - view.overall;

  const findingId = (key: string) => `${id}-f-${key}`;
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

  const openFinding = (category: AuditCategory, key: string) => {
    setOpen(category);
    goTo(findingId(key));
  };

  const putAside = (finding: ViewFinding) => {
    setAside([...aside, finding.key]);
    setStatus(x.aside.done.replace("{name}", finding.label));
    goTo(`${findingId(finding.key)}-back`, false);
  };

  const bringBack = (finding: ViewFinding) => {
    setAside(aside.filter((key) => key !== finding.key));
    setStatus(x.aside.restored.replace("{name}", finding.label));
    goTo(findingId(finding.key));
  };

  const jumps = [
    ...(all.length > 0 ? [{ href: "#report-plan", label: x.jump.plan }] : []),
    { href: "#report-areas", label: x.jump.areas },
    ...(view.home ? [{ href: "#report-google", label: x.jump.google }, { href: "#report-sharing", label: x.jump.share }] : []),
  ];

  return (
    <div className={`${styles.report} space-y-8 print:space-y-6`} data-viewer={view.viewer} data-audit-report="true">
      <style media="print">{PRINT_FRAME_CSS}</style>
      <p className={`${styles.printOnly} text-sm font-semibold text-primary`}>{t.printBrand}</p>
      <p role="status" className="sr-only">
        {status}
      </p>

      {/* The header: whose report, the score now and the score after the first fixes. */}
      <section className={`${styles.card} rounded-2xl border bg-card p-5 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.25)] sm:p-7`}>
        <div className={`${styles.headerRow} flex flex-col items-center gap-6 lg:flex-row lg:items-start`}>
          <div className="min-w-0 flex-1 text-center lg:text-left">
            <div className="flex flex-col items-center gap-4 lg:flex-row print:items-start">
              {view.previewImage ? (
                <div className="hidden size-20 shrink-0 overflow-hidden rounded-xl border sm:block">
                  <img src={view.previewImage} alt="" className="size-full object-cover" />
                </div>
              ) : null}
              <div className="max-w-full min-w-0">
                <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{t.eyebrow}</p>
                <h2 className="mt-2 line-clamp-2 text-2xl font-semibold tracking-tight break-words sm:text-3xl">{view.siteName}</h2>
              </div>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {view.domain} · {view.checked} · {view.pages}
            </p>
            <p className="mt-3 text-sm text-pretty">{t.bandText[view.band]}</p>
            {view.notAssessed ? <p className="mt-2 text-xs text-muted-foreground">{t.notAssessed.replace("{list}", view.notAssessed)}</p> : null}
          </div>
          <div className="flex shrink-0 items-start justify-center gap-2 sm:gap-5" data-dials={estimate === null ? 1 : 2}>
            <div className="flex flex-col items-center gap-1">
              <p className="text-sm font-semibold" aria-hidden="true">
                {estimate === null ? t.overall : x.dials.now}
              </p>
              <ScoreDial score={view.overall} band={view.band} label={t.dialLabel.replace("{score}", String(view.overall))} outOf={t.outOf} bandLabel={t.bands[view.band]} />
            </div>
            {estimate !== null ? (
              <>
                <ArrowRight className="mt-20 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="flex flex-col items-center gap-1" aria-live="polite" aria-atomic="true">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    {x.dials.estimate}
                    {gain > 0 ? <span className="rounded-full bg-emerald-500/10 px-1.5 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">+{gain}</span> : null}
                  </p>
                  <ScoreDial
                    estimate
                    score={estimate}
                    band={bandOf(estimate)}
                    label={x.dials.estimateAria.replace("{score}", String(estimate))}
                    outOf={t.outOf}
                    bandLabel={t.bands[bandOf(estimate)]}
                  />
                  {/* Into the dial's open end. */}
                  <p className="relative -mt-4 text-xs text-muted-foreground">{plural(x.dials.after, ticked.length)}</p>
                </div>
              </>
            ) : null}
          </div>
        </div>

        {estimate !== null ? (
          <div className="mt-5 rounded-xl bg-muted/40 p-4">
            <FirstFixes
              fixes={firstFixes}
              skipped={skipped}
              onToggle={(key) =>
                setSkipped((current) => {
                  const next = new Set(current);
                  if (!next.delete(key)) next.add(key);
                  return next;
                })
              }
              x={x}
              t={t}
            />
            <p className="mt-3 text-xs text-muted-foreground">
              {x.dials.note}
              {firstFixes.some((finding) => finding.category === "speed") ? ` ${x.dials.speedNote}` : ""}
            </p>
          </div>
        ) : null}

        <div className={`${styles.noPrint} mt-5 flex flex-wrap items-center justify-center gap-2 border-t pt-4 lg:justify-start`}>
          <button type="button" onClick={copyLink} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted">
            {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Share2 className="size-3.5" aria-hidden="true" />}
            {copied ? t.share.copied : t.share.copy}
          </button>
          <button
            type="button"
            onClick={() => {
              trackAuditEvent("audit_print", { domain: view.domain });
              window.print();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            {x.print}
          </button>
          <Link prefetch={false} href={view.checkAnotherHref} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            {t.checkAnother}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
          <nav aria-label={x.jump.label} className="flex flex-wrap items-center justify-center gap-x-1 text-sm lg:ml-auto">
            {jumps.map((jump) => (
              <a key={jump.href} href={jump.href} className="rounded-full px-2.5 py-1.5 font-medium text-primary hover:underline">
                {jump.label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* What is still locked, with one button for all of it. */}
      {view.lockedTotal > 0 ? (
        <>
          <LockedOverview
            total={view.lockedTotal}
            teasers={view.teasers}
            rows={view.categories.flatMap((category) => category.locked.map((locked) => ({ key: locked.key, severity: locked.severity, area: category.name }))).sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))}
            onUnlock={() => unlock("banner")}
            x={x}
            t={t}
          />
          <p className={`${styles.printOnly} text-sm`}>{plural(x.locked.print, view.lockedTotal)}</p>
        </>
      ) : view.unlocked ? (
        <p className={`${styles.noPrint} text-center text-sm text-muted-foreground`}>{t.unlockedNote}</p>
      ) : null}

      {/* When to do what. */}
      {all.length > 0 ? (
        <section id="report-plan" className="scroll-mt-24" aria-labelledby={`${id}-plan-title`}>
          <h3 id={`${id}-plan-title`} className="text-xl font-semibold tracking-tight">
            {x.plan.title}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{x.plan.intro}</p>
          <FixPlan findings={planned} locked={view.lockedPlan} onOpen={openFinding} onUnlock={() => unlock("plan")} x={x} t={t} />
          {asideCount > 0 ? <p className={`${styles.printOnly} mt-2 text-xs`}>{plural(x.aside.print, asideCount)}</p> : null}
        </section>
      ) : null}

      {/* The areas: a card each, the chosen one's findings below. */}
      <section id="report-areas" className="scroll-mt-24" aria-labelledby={`${id}-areas-title`}>
        <h3 id={`${id}-areas-title`} className="text-xl font-semibold tracking-tight">
          {t.categoriesTitle}
        </h3>
        <p className={`${styles.noPrint} mt-1 text-sm text-muted-foreground`}>{t.categoriesIntro}</p>

        <ul className={`${styles.noPrint} mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3`}>
          {view.categories.map((category) => {
            const Icon = CATEGORY_ICON[category.id];
            const isOpen = open === category.id;
            const setAsideHere = category.findings.filter((finding) => aside.includes(finding.key)).length;
            const total = category.findings.length - setAsideHere + category.locked.length;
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
                  {setAsideHere > 0 ? <span className="mt-1.5 block text-xs text-muted-foreground">{plural(x.aside.card, setAsideHere)}</span> : null}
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
            aside={aside}
            findingId={findingId}
            onAside={putAside}
            onBack={bringBack}
            onUnlock={() => unlock(category.id)}
            t={t}
            x={x}
          />
        ))}
      </section>

      {/* How the homepage is seen from outside. Not on a report stored before 16 Dec: its tags were not read. */}
      {view.home ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <section id="report-google" className={`${styles.card} min-w-0 scroll-mt-24 rounded-2xl border bg-card p-5`} aria-labelledby={`${id}-google-title`}>
            <h3 id={`${id}-google-title`} className="text-lg font-semibold tracking-tight">
              {x.google.title}
            </h3>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">{x.google.intro}</p>
            <GooglePreview home={view.home} siteName={view.siteName} x={x.google} />
          </section>
          <section id="report-sharing" className={`${styles.card} min-w-0 scroll-mt-24 rounded-2xl border bg-card p-5`} aria-labelledby={`${id}-sharing-title`}>
            <h3 id={`${id}-sharing-title`} className="text-lg font-semibold tracking-tight">
              {x.sharing.title}
            </h3>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">{x.sharing.intro}</p>
            <SharePreview home={view.home} x={x.sharing} />
          </section>
        </div>
      ) : null}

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

      {view.unlock ? <UnlockDialog open={dialog} onOpenChange={setDialog} unlock={view.unlock} x={x} close={t.dialog.close} /> : null}
    </div>
  );
}
