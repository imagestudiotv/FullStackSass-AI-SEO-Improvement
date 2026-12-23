"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, useTransition, type CSSProperties, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";

import { amount, channelName, counted, percent } from "@/components/impact/parts";
import { feedPath } from "@/lib/club/links";
import { postPath, topicPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import type { ImpactCopy } from "@/lib/i18n/impact";
import type { ManageCopy } from "@/lib/i18n/impact-manage";
import { externalOf, interactions, networkOf, networkShare, profilesOf, total, type ConnectedChannel } from "@/lib/impact/calc";
import { countArticleOpen } from "@/lib/impact/click-beacon";
import { CHANNEL_LOOK, type ImpactChannel, type ImpactRelationship } from "@/lib/impact/config";
import type { Answer, RowRef } from "@/lib/impact/manage";
import type { ConnectedNews } from "@/lib/impact/manage-actions";
import type { ManageBrief, ManageError, ManageProject, ManageRow } from "@/lib/impact/manage-types";

import type { Tab } from "./tabs";

/** The pieces the Impact dashboard's tabs and dialogs share (design RepGet-Impact-Complete-v11, its Admin part). */

export type Filters = { publisher: string; channel: ImpactChannel | ""; profile: string };
export const NO_FILTERS: Filters = { publisher: "", channel: "", profile: "" };

export type OpenDialog =
  | { kind: "add"; channel?: ImpactChannel; relationship?: ImpactRelationship }
  | { kind: "totals"; row: ManageRow }
  | { kind: "brief"; brief?: ManageBrief; source?: string }
  | { kind: "record"; brief: ManageBrief }
  | { kind: "project" | "commitments" | "results" | "invite" | "find" };

/** The report's words (`copy`), the dashboard's (`own`) and the reader's language. */
export type Words = { copy: ImpactCopy; locale: Locale; own: ManageCopy };

export type Desk = Words & {
  project: ManageProject;
  /** Every approved publication. Posts that wait and hidden ones are in no number. */
  rows: ManageRow[];
  /** Network posts under the hashtag that wait for a yes or a no. */
  pending: ManageRow[];
  hidden: ManageRow[];
  /** Links readers suggested on the public report (lib/impact/suggest.ts), waiting for "Add to report" or "Dismiss". */
  suggestions: ManageRow[];
  /** `rows` under the filters. */
  shown: ManageRow[];
  filters: Filters;
  setFilters: (filters: Filters) => void;
  go: (tab: Tab, options?: { filters?: Filters; channel?: ImpactChannel; edit?: ManageRow; query?: string }) => void;
  open: (dialog: OpenDialog) => void;
  say: (text: string) => void;
  /** The public report's whole address. */
  address: string;
  /** Whether YouTube's numbers are read (a key is set). */
  youtube: boolean;
  /** Whether the platforms' numbers can come from the workspace's connected accounts, which are connected, and where to connect them (lib/impact/connected.ts connectedLinks). */
  connected: ConnectedLinks;
  /** Opened from /admin/impact: an administrator, who also sees what the platforms sent (connected-tools.tsx). The server checks it again. */
  admin?: boolean;
};

export type ConnectedLinks = { on: boolean; channels: Record<ConnectedChannel, { connected: boolean; connectHref: string | null }> };

/** What the connected platforms said after links were added or a row saved. */
export function connectedSaid(desk: Pick<Desk, "own" | "copy" | "locale">, news: readonly ConnectedNews[]): string[] {
  const words = desk.own.connected;
  return news
    .map(({ channel, news: said, count }) => {
      const platform = CHANNEL_LOOK[channel].name;
      if (said === "unreadable") return counted(desk, words.unreadable, count, { platform });
      return said === "none" ? "" : format(words[said], { platform });
    })
    .filter(Boolean);
}

const DeskContext = createContext<Desk | null>(null);
export const DeskProvider = DeskContext.Provider;

export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error("useDesk outside the Impact dashboard");
  return desk;
}

export const refOf = (row: ManageRow): RowRef => (row.networkPostId ? { networkPostId: row.networkPostId } : { recordId: row.recordId });
/** How a form names a publication as a repost's original. */
export const originalRef = (row: ManageRow): string => row.recordId ?? row.networkPostId ?? "";
export const identity = (copy: ImpactCopy, row: ManageRow) => `${channelName(copy, row.channel)} · ${row.handle || row.publisher}`;

export const day = (value: string, locale: Locale) => formatDate(`${value}T00:00:00Z`, locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** What the server refused, in the reader's words. */
export function refusal({ copy, own }: Pick<Words, "copy" | "own">, answer: { error: ManageError; detail?: string }): string {
  const text = own.errors[answer.error] ?? own.errors.generic;
  if (answer.error === "channel") return format(text, { detail: answer.detail ? channelName(copy, answer.detail as ImpactChannel) : "" });
  return answer.detail ? `${text} (${answer.detail})` : text;
}

/** Sends one change to the server; what it refused is kept to show. */
export function useChange(words: Pick<Words, "copy" | "own">) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const send = <T extends object>(work: () => Promise<Answer<T>>, done?: (answer: T) => void) =>
    start(async () => {
      setError("");
      const answer = await work().catch((): Answer<T> => ({ ok: false, error: "generic" }));
      if (answer.ok) done?.(answer);
      else setError(refusal(words, answer));
    });
  return { busy, error, setError, send };
}

export function ChannelIcon({ channel }: { channel: ImpactChannel }) {
  if (channel === "network") return <Image className="rgicon" src="/images/repget-mark.png" alt="" width={30} height={30} />;
  const { colour, symbol } = CHANNEL_LOOK[channel];
  return (
    <i className="icon" style={{ background: colour }} aria-hidden="true">
      {symbol}
    </i>
  );
}

/** Where a publication opens: a Network post in the reader's language. */
export const hrefOf = (row: ManageRow, locale: Locale) => (row.networkPostId ? postPath(locale, row.networkPostId) : row.url);

/** A publication's title, opening it. An article's openings are counted (the design's "Link clicks"). */
export function RowLink({ row, className, children }: { row: ManageRow; className?: string; children?: ReactNode }) {
  const { locale } = useDesk();
  const label = children ?? row.title;
  const href = hrefOf(row, locale);
  if (!href) return <>{label}</>;
  const count = () => {
    if (row.channel === "article" && row.recordId) countArticleOpen(row.recordId, "workspace");
  };
  return (
    <a className={className} href={href} target="_blank" rel="nofollow noopener noreferrer" onClick={count} onAuxClick={(event) => event.button === 1 && count()}>
      {label} ↗
    </a>
  );
}

/** Who counted, and the day the numbers are from. */
export function SourceLine({ row, short = false }: { row: ManageRow; /** The date is beside it already. */ short?: boolean }) {
  const { copy, locale, project } = useDesk();
  return (
    <small>
      {project.sample ? copy.sources.source.sample : copy.sources.source[row.source]}
      {short ? null : ` · ${day(row.recordedOn, locale)}`}
    </small>
  );
}

/** One publication in a list (the design's item). */
export function Entry({ row }: { row: ManageRow }) {
  const desk = useDesk();
  const { copy, own } = desk;
  return (
    <div className="row entry">
      <ChannelIcon channel={row.channel} />
      <div className="who">
        <b>{row.publisher}</b> <small> · {channelName(copy, row.channel)}</small>
        <div>
          <RowLink row={row} />
        </div>
        {row.relationship === "repost" ? <small>{row.original ? format(own.amplification.original, { title: row.original }) : own.amplification.unlinked}</small> : null}
      </div>
      <div className="counter">
        <b>{amount(desk, row.counts[0])}</b>
        <small>{row.channel === "article" ? own.desk.pageViews : copy.metrics.views}</small>
      </div>
      <button type="button" className="compact" onClick={() => desk.open({ kind: "totals", row })}>
        {own.list.details}
      </button>
    </div>
  );
}

export function FilterBar() {
  const { copy, own, rows, filters, setFilters } = useDesk();
  const unique = <T,>(values: T[]) => [...new Set(values)];
  const ofPublisher = rows.filter((row) => !filters.publisher || row.publisher === filters.publisher);
  const ofChannel = ofPublisher.filter((row) => !filters.channel || row.channel === filters.channel);
  const choices: [label: string, value: string, options: [string, string][], change: (value: string) => Filters][] = [
    [own.filters.publishers, filters.publisher, unique(rows.map((row) => row.publisher)).map((name) => [name, name]), (publisher) => ({ ...NO_FILTERS, publisher })],
    [own.filters.channels, filters.channel, unique(ofPublisher.map((row) => row.channel)).map((channel) => [channel, channelName(copy, channel)]), (channel) => ({ ...filters, channel: channel as ImpactChannel, profile: "" })],
    [own.filters.profiles, filters.profile, unique(ofChannel.map((row) => identity(copy, row))).map((name) => [name, name]), (profile) => ({ ...filters, profile })],
  ];
  return (
    <div className="filters">
      {choices.map(([label, value, options, change]) => (
        <select key={label} aria-label={label} value={value} onChange={(event) => setFilters(change(event.target.value))}>
          <option value="">{label}</option>
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      ))}
      <button type="button" className="plain" onClick={() => setFilters(NO_FILTERS)}>
        {own.filters.reset}
      </button>
    </div>
  );
}

/** RepGet Network's part of the selection (the design's networkShow, "desk"). */
export function NetworkSpot({ onView }: { onView: () => void }) {
  const desk = useDesk();
  const { copy, locale, project, shown } = desk;
  const words = copy.spot;
  const social = shown.filter((row) => row.channel !== "article");
  const posts = networkOf(social);
  const outside = externalOf(posts);
  const count = interactions(posts);
  const share = networkShare(social);
  const numbers: [string, number | null][] = [
    [words.views, total(posts, 0)],
    [words.posts, posts.length],
    [words.profiles, profilesOf(posts)],
  ];
  let insight = words.none;
  if (outside.length) insight = counted(desk, words.external, outside.length, { n: amount(desk, interactions(outside)) });
  else if (posts.length) insight = words.included;
  return (
    <section className="networkSpot">
      <div className="spotHead">
        <Link href={feedPath(locale)} target="_blank" aria-label="RepGet Network">
          <Image className="rglogo day" src="/images/repget-logo.png" alt="" width={142} height={36} />
          <Image className="rglogo night" src="/images/repget-logo-light.png" alt="" width={142} height={36} />
        </Link>
        <strong>RepGet Network</strong>
      </div>
      <div className="spotCore">
        <div className="ring" style={{ "--pct": `${share ?? 0}%` } as CSSProperties}>
          <b>{share === null ? copy.na : percent(desk, share, 1)}</b>
        </div>
        <div className="spotStory">
          <strong>{count === null ? words.discover : counted(desk, words.interactions, count)}</strong>
          <small>{share === null ? words.invite : words.share}</small>
        </div>
      </div>
      <div className="spotNumbers">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <b>{amount(desk, value)}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <p className="insight">{insight}</p>
      <div className="spotFoot">
        <Link href={project.topic ? topicPath(locale, project.topic) : feedPath(locale)} target="_blank">
          {words.explore} ↗
        </Link>
        {posts.length ? (
          <button type="button" className="plain" onClick={onView}>
            {words.view}
          </button>
        ) : null}
      </div>
    </section>
  );
}

type ModalProps = { title: string; own: ManageCopy; onClose: () => void; onSubmit?: (form: FormData) => void; submit?: string; busy?: boolean; error?: string; extra?: ReactNode; children: ReactNode };

/** A dialog of the design: title, Close, the form, what went wrong, one button. Without `onSubmit` the button closes it. */
export function Modal({ title, own, onClose, onSubmit, submit, busy = false, error = "", extra, children }: ModalProps) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (onSubmit) onSubmit(new FormData(event.currentTarget));
    else onClose();
  };
  return (
    <dialog
      ref={box}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={send}>
        <div className="row">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>
            {own.dialog.close}
          </button>
        </div>
        {children}
        <p className="said bad" role="alert">
          {error}
        </p>
        <div className="buttons actions">
          {extra}
          <button type="submit" className="hot" disabled={busy}>
            {busy ? own.dialog.saving : (submit ?? own.dialog.done)}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** A text field of a form; its value is read when the form is sent. */
export function Field({ label, name, value, ...input }: { label: string; name: string; value?: string | number | null } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "name">) {
  return (
    <label>
      {label}
      <input name={name} defaultValue={value ?? ""} {...input} />
    </label>
  );
}

export const text = (form: FormData, name: string): string => String(form.get(name) ?? "");
export const ticked = (form: FormData, name: string): boolean => form.get(name) !== null;

/** The relationship of a publication, and its original when it is a repost. */
/** The relationships a post's own row offers (Daniel, 22 Dec 2026); a row that already has another keeps it in the list. */
const SHORT_RELATIONSHIPS: readonly ImpactRelationship[] = ["owned", "contributor", "unclassified"];

export function RelationshipFields({ row, relationship, article = false, short = false }: { row?: ManageRow; relationship?: ImpactRelationship; article?: boolean; short?: boolean }) {
  const { copy, own, rows } = useDesk();
  const [value, setValue] = useState<ImpactRelationship>(row?.relationship ?? relationship ?? "owned");
  const originals = rows.filter((item) => item !== row && item.channel !== "article" && item.relationship !== "repost");
  const current = row?.originalId ? rows.find((item) => item.recordId === row.originalId) : undefined;
  return (
    <>
      <label>
        {own.desk.relationship}
        <select name="relationship" value={value} onChange={(event) => setValue(event.target.value as ImpactRelationship)}>
          {(Object.keys(copy.relationships) as ImpactRelationship[])
            .filter((key) => !article || key !== "repost")
            .filter((key) => !short || SHORT_RELATIONSHIPS.includes(key) || key === row?.relationship)
            .map((key) => (
              <option key={key} value={key}>
                {copy.relationships[key]}
              </option>
            ))}
        </select>
      </label>
      {value === "repost" ? (
        <label>
          {own.desk.original}
          <select name="original" defaultValue={current ? originalRef(current) : ""}>
            <option value="">{own.desk.later}</option>
            {originals.map((item) => (
              <option key={item.id} value={originalRef(item)}>
                {channelName(copy, item.channel)} · {item.publisher} · {item.title}
              </option>
            ))}
          </select>
          <small>{own.dialog.repostNote}</small>
        </label>
      ) : null}
    </>
  );
}

/** Puts a text on the clipboard; false when the browser refuses. */
export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
