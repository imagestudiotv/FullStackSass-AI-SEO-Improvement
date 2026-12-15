import { Check, X } from "lucide-react";
import type { ReactNode } from "react";

import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import type { ProofCopy } from "@/lib/i18n/improvement-proof";
import { factNote, proofText, type Proof } from "@/lib/opportunities/proof";
import type { OpportunityView } from "@/lib/opportunities/shared";
import { cn } from "@/lib/utils";

/**
 * The proof of a problem, drawn (Daniel, 15 Dec: real proof instead of a
 * before/after): what was measured or looked for on the customer's own
 * website (lib/opportunities/proof.ts), and the picture of their page as the
 * scan saw it. Every fact is written out; colour only supports the words.
 */

/** The heading above each kind of proof. */
export function proofTitle(proof: Proof, copy: ProofCopy): string {
  if (proof.type === "facts") return copy.facts.titles[proof.kind] ?? copy.title;
  return { speed: copy.speedTitle, pages: copy.pagesTitle, services: copy.servicesTitle, blog: copy.blogTitle, phone: copy.phoneTitle, checks: copy.checksTitle }[proof.type];
}

/** The two bars, to scale: the slower one fills the width. */
function SpeedBars({ proof, copy, locale, compact }: { proof: Extract<Proof, { type: "speed" }>; copy: ProofCopy; locale: Locale; compact?: boolean }) {
  const longest = Math.max(proof.seconds, proof.goodSeconds);
  const bars = [
    { label: copy.speedToday, value: proof.seconds, bar: "bg-red-500 dark:bg-red-400", text: "text-red-700 dark:text-red-300" },
    { label: copy.speedFast, value: proof.goodSeconds, bar: "bg-emerald-500 dark:bg-emerald-400", text: "text-emerald-700 dark:text-emerald-300" },
  ];
  return (
    <dl className={compact ? "space-y-2.5" : "space-y-4"} data-proof-speed>
      {bars.map((bar) => (
        <div key={bar.label}>
          <div className="flex items-baseline justify-between gap-3">
            <dt className={cn("text-foreground", compact ? "text-xs font-medium" : "text-sm font-medium")}>{bar.label}</dt>
            <dd className={cn("font-semibold whitespace-nowrap tabular-nums", bar.text, compact ? "text-base" : "text-2xl")}>{format(copy.seconds, { seconds: formatNumber(bar.value, locale) })}</dd>
          </div>
          <div className={cn("mt-1 overflow-hidden rounded-full bg-muted", compact ? "h-2" : "h-3")} aria-hidden="true">
            <div className={cn("h-full rounded-full", bar.bar)} style={{ width: `${Math.max(4, Math.round((bar.value / longest) * 100))}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}

/** One line of a list: the fact, and what was found, as a word. */
function Row({ ok = false, label, state, mono = false }: { ok?: boolean; label: string; state?: string; mono?: boolean }) {
  const Icon = ok ? Check : X;
  return (
    <li className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", ok ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300")}>
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
      <span className={cn("min-w-0 flex-1 text-foreground", mono ? "font-mono text-[13px] leading-5 break-all" : "break-words")}>{label}</span>
      {state ? <span className={cn("shrink-0 text-xs leading-5 font-medium", ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>{state}</span> : null}
    </li>
  );
}

/** Pages as Google lists them (address, title, text), each with what is wrong beside it. */
function GoogleResults({ proof, copy, locale }: { proof: Extract<Proof, { type: "facts" }>; copy: ProofCopy; locale: Locale }) {
  return (
    <ul className="space-y-2.5" data-proof-google>
      {proof.rows.map((row, index) => {
        const note = factNote(row, copy, locale);
        return (
          <li key={`${index}-${row.text}`} className="rounded-lg border bg-background px-3.5 py-3">
            {row.url ? <p className="truncate text-xs text-muted-foreground">{row.url}</p> : null}
            <p className="mt-0.5 text-base leading-snug break-words text-[#1a0dab] dark:text-[#8ab4f8]">{row.text}</p>
            {row.detail ? <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed break-words text-muted-foreground">{row.detail}</p> : null}
            {note ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-700 dark:text-red-300">
                <X className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{note}</span>
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Any other list of facts: the page, link or search, then what is wrong with it underneath (a note can be long). */
function FactList({ proof, copy, locale }: { proof: Extract<Proof, { type: "facts" }>; copy: ProofCopy; locale: Locale }) {
  return (
    <List>
      {proof.rows.map((row, index) => {
        const note = factNote(row, copy, locale);
        return (
          <li key={`${index}-${row.text}`} className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300">
              <X className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-foreground", row.mono ? "font-mono text-[13px] leading-5 break-all" : "break-words")}>{row.text}</span>
              {row.detail ? <span className="block text-xs break-words text-muted-foreground">{row.detail}</span> : null}
              {note ? <span className="mt-0.5 block text-xs font-medium break-words text-red-700 dark:text-red-300">{note}</span> : null}
            </span>
          </li>
        );
      })}
    </List>
  );
}

const List = ({ children }: { children: ReactNode }) => <ul className="divide-y rounded-lg border bg-background">{children}</ul>;

/** The facts in full, for the improvement's own page. */
export function ProofFacts({ proof, copy, locale }: { proof: Proof; copy: ProofCopy; locale: Locale }) {
  return (
    <div className="space-y-3" data-proof={proof.type}>
      <h4 className="text-sm font-semibold text-foreground">{proofTitle(proof, copy)}</h4>
      {proof.type === "speed" ? (
        <>
          <SpeedBars proof={proof} copy={copy} locale={locale} />
          <p className="text-sm leading-relaxed text-muted-foreground">{proofText(proof, copy, locale).join(" ")}</p>
          <p className="text-xs text-muted-foreground">{copy.speedSource}</p>
        </>
      ) : proof.type === "pages" ? (
        <>
          <List>
            {proof.pages.map((page, index) => (
              <Row key={`${index}-${page.path}`} mono label={page.path} state={page.status ? format(copy.statusLabel, { status: String(page.status) }) : copy.notOpening} />
            ))}
          </List>
          {proof.total > proof.pages.length ? <p className="text-xs text-muted-foreground">{format(copy.morePages, { count: formatNumber(proof.total - proof.pages.length, locale) })}</p> : null}
        </>
      ) : proof.type === "facts" ? (
        <>
          {proof.style === "google" ? <GoogleResults proof={proof} copy={copy} locale={locale} /> : <FactList proof={proof} copy={copy} locale={locale} />}
          {proof.total > proof.rows.length ? <p className="text-xs text-muted-foreground">{format(copy.morePages, { count: formatNumber(proof.total - proof.rows.length, locale) })}</p> : null}
        </>
      ) : proof.type === "services" ? (
        <List>
          {proof.missing.map((name) => (
            <Row key={`no-${name}`} label={name} state={copy.noPage} />
          ))}
          {proof.have.map((name) => (
            <Row key={`yes-${name}`} ok label={name} state={copy.hasPage} />
          ))}
        </List>
      ) : proof.type === "checks" ? (
        <List>
          {proof.checks.map((check) => (
            <Row key={check} label={copy.checks[check]} state={copy.notFound} />
          ))}
        </List>
      ) : proof.type === "blog" ? (
        <div className="rounded-lg border bg-background px-4 py-3">
          {proofText(proof, copy, locale).map((line, index) => (
            <p key={line} className={index === 0 ? "text-base font-semibold text-foreground" : "mt-0.5 text-sm font-medium text-red-700 dark:text-red-300"}>
              {line}
            </p>
          ))}
        </div>
      ) : (
        <List>
          {proofText(proof, copy, locale).map((line) => (
            <Row key={line} label={line} />
          ))}
        </List>
      )}
    </div>
  );
}

/** The customer's page as the scan saw it: in a phone's frame, or a browser's width. */
export function ProofPicture({ picture, domain, date, copy, locale }: { picture: NonNullable<OpportunityView["proofPicture"]>; domain: string; date: Date; copy: ProofCopy; locale: Locale }) {
  const phone = picture.device === "mobile";
  return (
    <figure className={cn("w-full", phone && "mx-auto max-w-[260px]")} data-proof-picture={picture.device}>
      <div className={cn("overflow-hidden border bg-muted shadow-sm", phone ? "rounded-[1.75rem] border-[5px] border-foreground/80 dark:border-foreground/40" : "rounded-xl")} style={{ aspectRatio: phone ? "390 / 844" : "1440 / 900" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture */}
        <img src={picture.src} alt={format(copy.pictureAlt, { domain })} className="size-full object-cover object-top" />
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">
        {format(copy.pictureNote, { date: formatDate(date, locale, { day: "numeric", month: "long", year: "numeric" }) })}
      </figcaption>
    </figure>
  );
}

/** How many facts the dashboard card shows. */
const CARD_FACTS = 3;

/** The proof in the dashboard card's corner: the bars, else the picture, else the first facts. Null when there is none. */
export function ProofThumb({ opportunity, domain, copy, locale }: { opportunity: Pick<OpportunityView, "proof" | "proofPicture">; domain: string; copy: ProofCopy; locale: Locale }) {
  const { proof, proofPicture } = opportunity;
  if (proof?.type === "speed") {
    return (
      <div className="rounded-lg border bg-card p-3.5" data-proof-thumb="speed">
        <p className="mb-2.5 text-xs font-semibold text-muted-foreground">{copy.speedTitle}</p>
        <SpeedBars proof={proof} copy={copy} locale={locale} compact />
      </div>
    );
  }
  if (proofPicture) {
    return (
      <div className="overflow-hidden rounded-lg border bg-muted" style={{ aspectRatio: "16 / 10" }} data-proof-thumb="picture">
        {/* A phone screen is cropped around its middle, where the missing place is marked. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture */}
        <img src={proofPicture.src} alt={format(copy.pictureAlt, { domain })} className={cn("size-full object-cover", proofPicture.device === "mobile" ? "object-center" : "object-top")} />
      </div>
    );
  }
  if (!proof) return null;
  return (
    <div className="rounded-lg border bg-card p-3.5" data-proof-thumb="facts">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{proofTitle(proof, copy)}</p>
      <ul className="space-y-1.5">
        {proofText(proof, copy, locale)
          .slice(0, CARD_FACTS)
          .map((line) => (
            <li key={line} className="flex items-start gap-2 text-xs text-foreground">
              {proof.type === "blog" ? null : <X className="mt-0.5 size-3 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />}
              <span className="min-w-0 break-words">{line}</span>
            </li>
          ))}
      </ul>
    </div>
  );
}
