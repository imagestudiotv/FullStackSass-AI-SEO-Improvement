"use client";

/*
  eslint-disable @next/next/no-img-element --
  The pictures are the audited site's own icon and sharing picture, on a host
  not knowable ahead of time (see report-view.tsx): next/image would need a
  wildcard remote.
*/
import { AlertTriangle, Check, Globe, ImageOff, Monitor, Smartphone, type LucideIcon } from "lucide-react";
import { useCallback, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import type { HomePreview } from "@/lib/audit/interactive/types";
import type { AuditReportExtraCopy } from "@/lib/i18n/dec16-audit";
import { plural } from "@/lib/i18n/format";

import { addressTrail, clip, lengthVerdict, SNIPPET, SNIPPET_MIN, type LengthVerdict, type SnippetDevice } from "./snippet";
import styles from "./report.module.css";

/** Small tabs: arrow keys, Home and End move between them, as the tabs pattern expects. */
function Tabs<Id extends string>({ label, tabs, children }: { label: string; tabs: { id: Id; label: string; icon?: LucideIcon }[]; children: (active: Id) => ReactNode }) {
  const base = useId();
  const [active, setActive] = useState<Id>(tabs[0].id);
  const buttons = useRef(new Map<Id, HTMLButtonElement>());

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = tabs.length - 1;
    const steps: Record<string, number> = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    const target = steps[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setActive(tabs[target].id);
    buttons.current.get(tabs[target].id)?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label={label} className={`${styles.noPrint} inline-flex max-w-full flex-wrap gap-1 rounded-full border bg-muted/50 p-1`}>
        {tabs.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                if (element) buttons.current.set(tab.id, element);
                else buttons.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${base}-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => move(event, index)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${selected ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
            >
              {tab.icon ? <tab.icon className="size-3.5" aria-hidden="true" /> : null}
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${active}`} tabIndex={0} className="mt-4 rounded-xl">
        {children(active)}
      </div>
    </>
  );
}

/** A picture of the audited site; `onFail` also hears about one that failed before the page was live. */
function SitePicture({ src, className, onFail }: { src: string; className: string; onFail: () => void }) {
  const check = useCallback(
    (element: HTMLImageElement | null) => {
      if (element && element.complete && element.naturalWidth === 0 && element.currentSrc) onFail();
    },
    [onFail],
  );
  return <img ref={check} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={onFail} className={className} />;
}

const VERDICT_TEXT: Record<LengthVerdict, string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  long: "text-red-600 dark:text-red-400",
  short: "text-amber-700 dark:text-amber-400",
  missing: "text-red-600 dark:text-red-400",
};
const VERDICT_BAR: Record<LengthVerdict, string> = { good: "bg-emerald-500", long: "bg-red-500", short: "bg-amber-500", missing: "bg-red-500" };

/** The meter's scale goes past the limit, so "too long" is visible as more than full. */
const SCALE = 1.5;

function LengthMeter({ label, text, min, max, x }: { label: string; text: string | null; min: number; max: number; x: AuditReportExtraCopy["google"] }) {
  const length = text?.trim().replace(/\s+/g, " ").length ?? 0;
  const verdict = lengthVerdict(length, min, max);
  const { cut } = clip(text ?? "", max);
  return (
    <div data-meter={verdict}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${VERDICT_TEXT[verdict]}`}>
          {verdict === "good" ? <Check className="size-3.5" aria-hidden="true" /> : <AlertTriangle className="size-3.5" aria-hidden="true" />}
          {x.verdict[verdict]}
        </span>
      </p>
      <div className="relative mt-1.5 h-2 rounded-full bg-muted" aria-hidden="true">
        <span className={`block h-full rounded-full ${VERDICT_BAR[verdict]}`} style={{ width: `${Math.min(100, (length / (max * SCALE)) * 100)}%` }} />
        <span className="absolute -top-1 h-4 w-0.5 rounded bg-foreground/60" style={{ left: `${100 / SCALE}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{plural(x.length, length, { max })}</p>
      {cut ? (
        <p className="mt-1 text-xs break-words text-muted-foreground" data-cut="true">
          <span className="font-semibold">{x.cut}</span> <span className="line-through decoration-red-500/60">{cut}</span>
        </p>
      ) : null}
    </div>
  );
}

/** How the homepage's result can look in Google, on a computer and on a phone, with what is cut off. */
export function GooglePreview({ home, siteName, x }: { home: HomePreview; siteName: string; x: AuditReportExtraCopy["google"] }) {
  const { trail, host } = addressTrail(home.url);
  const [noIcon, setNoIcon] = useState(false);
  const iconFailed = useCallback(() => setNoIcon(true), []);
  return (
    <Tabs<SnippetDevice>
      label={x.tabs}
      tabs={[
        { id: "computer", label: x.computer, icon: Monitor },
        { id: "phone", label: x.phone, icon: Smartphone },
      ]}
    >
      {(device) => {
        const limits = SNIPPET[device];
        return (
          <div className="space-y-4">
            <div className={`${styles.screen} rounded-2xl border p-4 ${device === "phone" ? "max-w-[22rem]" : ""}`} data-google={device}>
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-card">
                  {home.faviconUrl && !noIcon ? <SitePicture src={home.faviconUrl} className="size-4.5 object-contain" onFail={iconFailed} /> : <Globe className="size-4 text-muted-foreground" aria-hidden="true" />}
                </span>
                <span className="min-w-0 text-xs leading-tight">
                  <span className="block truncate font-medium">{siteName.length <= 40 ? siteName : host}</span>
                  <span className="block truncate text-muted-foreground">{trail}</span>
                </span>
              </div>
              <p className={`${styles.resultTitle} mt-2 leading-snug break-words ${device === "phone" ? "text-lg" : "text-xl"}`}>{home.title ? clip(home.title, limits.titleMax).shown : host}</p>
              {home.description ? <p className="mt-1 text-sm leading-normal break-words text-muted-foreground">{clip(home.description, limits.descriptionMax).shown}</p> : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <LengthMeter label={x.titleLabel} text={home.title} min={SNIPPET_MIN.title} max={limits.titleMax} x={x} />
              <LengthMeter label={x.descriptionLabel} text={home.description} min={SNIPPET_MIN.description} max={limits.descriptionMax} x={x} />
            </div>
            {!home.title || !home.description ? (
              <Notes notes={[...(home.title ? [] : [x.noTitle]), ...(home.description ? [] : [x.noDescription])]} />
            ) : null}
          </div>
        );
      }}
    </Tabs>
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <ul className="space-y-1.5">
      {notes.map((note) => (
        <li key={note} className="flex items-start gap-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          {note}
        </li>
      ))}
    </ul>
  );
}

type Place = "chat" | "post" | "x";

/** What each place draws: X reads its own tags first, then the og: ones; the page's title stands in for a missing one. */
export function sharedCard(home: HomePreview, place: Place): { title: string | null; description: string | null; image: string | null; large: boolean } {
  const og = { title: home.og.title ?? home.title, description: home.og.description, image: home.og.image };
  if (place !== "x") return { ...og, large: place === "post" };
  return {
    title: home.x.title ?? og.title,
    description: home.x.description ?? og.description,
    image: home.x.image ?? og.image,
    // Only the large card shows a wide picture; without the tag X draws the small one.
    large: home.x.card === "summary_large_image",
  };
}

/** How a link to the homepage looks in a chat, a social post and on X, from its own sharing tags. */
export function SharePreview({ home, x }: { home: HomePreview; x: AuditReportExtraCopy["sharing"] }) {
  const { host } = addressTrail(home.url);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Tabs<Place>
      label={x.tabs}
      tabs={[
        { id: "chat", label: x.chat },
        { id: "post", label: x.post },
        { id: "x", label: x.x },
      ]}
    >
      {(place) => {
        const card = sharedCard(home, place);
        const broken = card.image !== null && failed === card.image;
        const picture = (className: string) =>
          card.image && !broken ? (
            <SitePicture key={card.image} src={card.image} className={`${className} object-cover`} onFail={() => setFailed(card.image)} />
          ) : (
            <span className={`${className} flex items-center justify-center bg-muted text-muted-foreground`} data-no-picture="true">
              <ImageOff className="size-5" aria-hidden="true" />
            </span>
          );
        const words = (
          <>
            {card.title ? <p className="line-clamp-2 text-sm font-semibold break-words">{card.title}</p> : null}
            {card.description ? <p className="mt-0.5 line-clamp-2 text-xs break-words text-muted-foreground">{card.description}</p> : null}
            <p className="mt-1 truncate text-xs text-muted-foreground">{host}</p>
          </>
        );
        const ownTitle = place === "x" ? (home.x.title ?? home.og.title) : home.og.title;
        const notes = [
          ...(card.image === null ? [x.noPicture] : broken ? [x.pictureFailed] : []),
          ...(ownTitle ? [] : [card.title ? x.noTitle : x.noTitleAtAll]),
          ...(card.description ? [] : [x.noDescription]),
        ];
        return (
          <div className="space-y-4">
            <div className={`${styles.screen} rounded-2xl border p-4`} data-share={place}>
              {place === "chat" ? (
                <div className="ml-auto max-w-xs rounded-2xl rounded-br-sm bg-emerald-100 p-1.5 dark:bg-emerald-950">
                  <div className="flex gap-2.5 overflow-hidden rounded-xl bg-card">
                    {picture("block w-20 shrink-0 self-stretch")}
                    <div className="min-w-0 flex-1 py-2 pr-2.5">{words}</div>
                  </div>
                  <p className="truncate px-1.5 pt-1.5 pb-0.5 text-xs">{home.url}</p>
                </div>
              ) : card.large ? (
                <div className="mx-auto max-w-sm overflow-hidden rounded-xl border bg-card">
                  {picture("block aspect-[1.91/1] w-full")}
                  <div className="border-t p-3">{words}</div>
                </div>
              ) : (
                <div className="mx-auto flex max-w-sm overflow-hidden rounded-xl border bg-card">
                  {picture("block w-28 shrink-0 self-stretch")}
                  <div className="min-w-0 flex-1 border-l p-3">{words}</div>
                </div>
              )}
            </div>
            {notes.length > 0 ? (
              <Notes notes={notes} />
            ) : (
              <p className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {x.allSet}
              </p>
            )}
          </div>
        );
      }}
    </Tabs>
  );
}
