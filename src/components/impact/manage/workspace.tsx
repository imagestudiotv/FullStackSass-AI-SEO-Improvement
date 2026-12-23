"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { counted } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import { figuresOf, profilesOf, socialOf, unique } from "@/lib/impact/calc";
import type { ImpactChannel } from "@/lib/impact/config";
import { isCounted, isPublicRow, isSuggestion, type ManageCard, type ManageProject } from "@/lib/impact/manage-types";

import { Backlinks } from "./backlinks";
import { ExternalDesk, LinkTables, Visibility } from "./desk";
import { DeskDialog } from "./dialogs";
import { Amplification, Contributors, Delivery, Mentions } from "./engagement";
import { Channels, Overview, PublicationList } from "./overview";
import { Suggestions } from "./suggestions";
import { day, DeskProvider, FilterBar, identity, NO_FILTERS, useDesk, type Desk, type Filters, type ConnectedLinks, type OpenDialog, type Words } from "./shared";
import { TABS, type Tab } from "./tabs";

import "./manage.css";

/** One project of the Impact dashboard (design RepGet-Impact-Complete-v11, "Admin"): its cover, its eleven tabs and its dialogs. */

/** The tabs that read the whole project, so no filter belongs above them. */
const UNFILTERED: readonly Tab[] = ["tables", "visibility", "delivery", "backlinks"];

function Cover() {
  const desk = useDesk();
  const { copy, own, project, rows, locale } = desk;
  const social = socialOf(rows);
  const { periodStart, periodEnd } = project;
  const period = [periodStart, periodEnd].filter((date): date is string => date !== null).map((date) => day(date, locale));
  return (
    <div className={`cover${project.coverUrl ? " pictured" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own picture, already sized when it was uploaded */}
      {project.coverUrl ? <img className="picture" src={project.coverUrl} alt="" /> : null}
      <div className="eyebrow">● {copy.sources.pin[figuresOf(rows, project.sample)]}</div>
      <h1>
        {project.name} {project.subtitle ? <span>{project.subtitle}</span> : null}
      </h1>
      <div className="by">{project.preparedBy}</div>
      <div className="details">
        {[
          counted(desk, own.home.publications, rows.length),
          counted(desk, own.cover.channels, unique(social.map((row) => row.channel)).length),
          counted(desk, copy.profiles, profilesOf(social)),
          unique(period).join(" - ") || own.cover.noPeriod,
          project.topic ? `#${project.topic}` : "",
        ]
          .filter(Boolean)
          .join("  ·  ")}
      </div>
    </div>
  );
}

/** The way to the first report. It goes away once the report is public with something in it. */
function Steps() {
  const { own, project, rows, pending, go, open } = useDesk();
  const words = own.steps;
  if (project.sample || (project.isPublic && rows.some(isPublicRow))) return null;
  const steps: { key: string; title: string; text: string; ready: boolean; button: string; act?: () => void }[] = [
    { key: "create", title: words.create, text: project.name, ready: true, button: "" },
    { key: "hashtag", title: words.hashtag, text: words.hashtagText, ready: project.topic !== null, button: own.find.addTopic, act: () => open({ kind: "project" }) },
    { key: "approve", title: words.approve, text: words.approveText, ready: project.topic !== null && pending.length === 0, button: own.overview.look, act: () => open({ kind: "find" }) },
    { key: "links", title: words.links, text: words.linksText, ready: rows.some((row) => !row.networkPostId), button: own.bar.add, act: () => open({ kind: "add" }) },
    { key: "publish", title: words.publish, text: words.publishText, ready: project.isPublic, button: own.bar.review, act: () => go("visibility") },
  ];
  const next = steps.find((step) => !step.ready)?.key;
  return (
    <section className="box steps">
      <h2>{words.title}</h2>
      <ol>
        {steps.map((step, index) => (
          <li key={step.key} className={step.ready ? "ready" : step.key === next ? "next" : undefined}>
            <i aria-hidden="true">{step.ready ? "✓" : index + 1}</i>
            <b>{step.title}</b>
            <small>{step.text}</small>
            {step.ready ? (
              <small>{words.done}</small>
            ) : (
              <button type="button" className={step.key === next ? "compact hot" : "compact"} onClick={step.act}>
                {step.button}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export type WorkspaceProps = Words & {
  project: ManageProject;
  /** The projects the picker offers. */
  projects: Pick<ManageCard, "id" | "name">[];
  /** /dashboard/impact or /admin/impact. */
  base: string;
  address: string;
  youtube: boolean;
  connected: ConnectedLinks;
  /** The workspace an administrator is a guest in. */
  guest: string | null;
  start: Tab;
};

export function ImpactWorkspace({ project, projects, base, address, youtube, connected, guest, start, copy, own, locale }: WorkspaceProps) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(start);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<ImpactChannel>("network");
  const [editing, setEditing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  // On a phone the tabs are a strip that scrolls sideways: keeps the open one in sight.
  useEffect(() => {
    const strip = document.getElementById("impact-tabs");
    const open = document.getElementById(`impact-tab-${tab}`);
    if (strip && open) strip.scrollLeft = open.offsetLeft - strip.offsetLeft - (strip.clientWidth - open.offsetWidth) / 2;
  }, [tab]);

  const rows = project.rows.filter(isCounted);
  const shown = rows.filter((row) => (!filters.publisher || row.publisher === filters.publisher) && (!filters.channel || row.channel === filters.channel) && (!filters.profile || identity(copy, row) === filters.profile));
  const show = (next: Tab) => {
    setTab(next);
    setEditing(null);
    setQuery("");
    window.history.replaceState(null, "", `${base}/${project.id}${next === "overview" ? "" : `?tab=${next}`}`);
  };
  const desk: Desk = {
    copy,
    own,
    locale,
    project,
    rows,
    shown,
    pending: project.rows.filter((row) => row.approval === "pending" && !isSuggestion(row)),
    suggestions: project.rows.filter(isSuggestion),
    hidden: project.rows.filter((row) => row.approval === "hidden"),
    filters,
    setFilters,
    go: (next, options = {}) => {
      show(next);
      setFilters(options.filters ?? NO_FILTERS);
      if (options.query) setQuery(options.query);
      if (options.edit) {
        setChannel(options.edit.channel);
        setEditing(options.edit.id);
        return;
      }
      if (options.channel) setChannel(options.channel);
      document.getElementById("impact-tabs")?.scrollIntoView({ block: "start" });
    },
    open: setDialog,
    say: (text) => toast(text),
    address,
    youtube,
    connected,
    admin: base.startsWith("/admin"),
  };
  const list = { query, onQuery: setQuery };
  const views: Record<Tab, () => ReactNode> = {
    overview: () => <Overview {...list} />,
    tables: () => (
      <LinkTables
        channel={channel}
        editing={rows.find((row) => row.id === editing) ?? null}
        onChannel={(next) => {
          setChannel(next);
          setEditing(null);
        }}
        onEditing={(row) => setEditing(row?.id ?? null)}
      />
    ),
    external: () => <ExternalDesk />,
    visibility: () => <Visibility />,
    delivery: () => <Delivery />,
    publications: () => <PublicationList {...list} />,
    channels: () => <Channels />,
    mentions: () => <Mentions />,
    amplification: () => <Amplification />,
    contributors: () => <Contributors />,
    backlinks: () => <Backlinks />,
  };
  const open = rows.filter(isPublicRow).length;

  return (
    <DeskProvider value={desk}>
      <div className="rgm">
        {guest ? <p className="guest">{format(own.bar.guest, { workspace: guest })}</p> : null}
        <div className="row toolbar">
          <div className="buttons">
            <small>
              <Link href={base}>{own.bar.campaigns}</Link> / <b>{own.bar.overview}</b>
            </small>
            {projects.length > 1 ? (
              <select aria-label={own.bar.project} value={project.id} onChange={(event) => router.push(`${base}/${event.target.value}`)}>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <div className="buttons">
            <button type="button" onClick={() => setDialog({ kind: "project" })}>
              {own.bar.settings}
            </button>
            <button type="button" onClick={() => setDialog({ kind: "find" })}>
              ⌕ {own.bar.find}
            </button>
            <button type="button" onClick={() => setDialog({ kind: "add" })}>
              ＋ {own.bar.add}
            </button>
            <button type="button" className="hot" onClick={() => desk.go("visibility")}>
              {own.bar.review}
            </button>
          </div>
        </div>
        {project.removed ? <p className="waiting">{own.visibility.down}</p> : null}
        <Cover />
        <div className="tabs" role="tablist" aria-label={own.tabsLabel} id="impact-tabs">
          {TABS.map((key) => (
            <button
              type="button"
              role="tab"
              key={key}
              id={`impact-tab-${key}`}
              aria-selected={key === tab}
              aria-controls="impact-panel"
              onClick={() => {
                show(key);
                setFilters(NO_FILTERS);
              }}
            >
              {own.tabs[key]}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="impact-panel" aria-labelledby={`impact-tab-${tab}`}>
          {tab === "overview" ? <Steps /> : null}
          {desk.pending.length && (tab === "overview" || tab === "publications" || tab === "tables") ? (
            <div className="waiting">
              <span>{counted(desk, own.overview.waiting, desk.pending.length, { topic: project.topic ?? "" })}</span>
              <button type="button" onClick={() => setDialog({ kind: "find" })}>
                {own.overview.look}
              </button>
            </div>
          ) : null}
          {tab === "overview" || tab === "publications" || tab === "tables" ? <Suggestions /> : null}
          {UNFILTERED.includes(tab) ? null : <FilterBar />}
          {tab === "overview" && open < rows.length ? <p className="note">{format(own.overview.publicOf, { shown: open, total: rows.length })}</p> : null}
          {views[tab]()}
        </div>
        <div className="foot">
          {/* Which numbers RepGet reads itself: YouTube with its key, the connected social accounts with bundle.social (connected.ts). */}
          <span>{project.sample ? own.foot.sample : youtube ? (connected.on ? own.foot.social : own.foot.manual) : connected.on ? own.foot.socialNetwork : own.foot.network}</span>
          <span>
            {project.reference} · <b>RepGet Impact</b>
          </span>
        </div>
        {dialog ? <DeskDialog dialog={dialog} leave={base} onClose={() => setDialog(null)} /> : null}
      </div>
    </DeskProvider>
  );
}
