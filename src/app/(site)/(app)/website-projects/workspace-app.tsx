"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useTransition, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { ClientText } from "@/components/client-text";
import { Ico } from "@/components/website-funnel/icons";
import { quoteShortfall, quoteTopUpHref } from "@/lib/credits/quote-topup-shared";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber, pluralForm } from "@/lib/i18n/format";
import type { WorkspaceCopy } from "@/lib/i18n/website-project-workspace";
import type { WorkspaceUiCopy } from "@/lib/i18n/website-workspace-ui";
import type { WebsiteCreationCopy } from "@/lib/marketing/website-creation/copy";
import type { WebsiteImprovementsCopy } from "@/lib/marketing/website-improvements/copy";
import { payWebsiteProject } from "@/lib/website-projects/actions";
import { conceptHtml, reviewPlanHtml } from "@/lib/website-projects/concept-templates";
import { claimWebsiteDraft } from "@/lib/website-projects/draft-actions";
import { artworkSvg } from "@/lib/website-projects/mockup-data";
import {
  answerProjectApproval,
  finishProjectUpload,
  markProjectRead,
  prepareProjectUpload,
  sendProjectMessage,
  startWebsiteProject,
  updateProjectBrief,
} from "@/lib/website-projects/workspace-actions";
import {
  checkProjectFile,
  CREATION_TYPES,
  FINAL_STAGE,
  IMPROVEMENT_FOCUS,
  MAX_MESSAGE_LENGTH,
  PROJECT_FILE_ACCEPT,
  type CreationType,
  type ImprovementFocus,
  type ProjectDetail,
  type ProjectFileView,
  type ProjectMessageView,
  type ProjectSummary,
  type ProjectTrack,
} from "@/lib/website-projects/workspace-shared";

import a from "../../admin/website-projects/projects.module.css";
import w from "./workspace.module.css";

/**
 * The customer's website project workspace (Dec 8 ticket: the client view of
 * repget-website-creation-v7.html / -improvements-v3.html), inside the app
 * shell, whose header already has the credits, bell and account. Project
 * switcher and New project; tabs Conversation, Brief, Files, Proposals (a dot
 * while a proposal waits) and Milestones; the conversation with attachments
 * and its cards (concept, proposal with "Review & pay", review requests,
 * files, progress); the rail with status, domain, the six-stage journey, the
 * concept and the team, and "Ready to grow" after launch.
 *
 * Every action is G1's server API (lib/website-projects/workspace-actions.ts,
 * payWebsiteProject); the page is read again after each and every 20 seconds
 * while in view, so the team's replies arrive on their own.
 */

export type ConceptCopy = {
  creation: Pick<WebsiteCreationCopy, "concept" | "types">;
  improvements: Pick<WebsiteImprovementsCopy, "plan" | "focus" | "build">;
};

type Props = {
  locale: Locale;
  ui: WorkspaceUiCopy;
  names: Pick<WorkspaceCopy, "teamName" | "stages" | "statuses" | "siteTypes" | "errors">;
  /** The signed-in person, the contact on a project started here. */
  account: { name: string; email: string };
  concept: ConceptCopy;
  projects: ProjectSummary[];
  project: ProjectDetail | null;
  available: number;
  draftPending: boolean;
  /** ?type= from the sidebar: open "New project", with the redesign form when asked for. */
  openNew: "redesign" | "choose" | null;
  notice: ReactNode;
  links: { creation: string; improvements: string; pricing: string };
};

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

function initials(name: string): string {
  // Words only: a dash or symbol between words is not an initial ("TEST – please ignore" came out "T–").
  const parts = name.trim().split(/\s+/).filter((part) => /^[\p{L}\p{N}]/u.test(part));
  return ((parts[0]?.[0] ?? "P") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "website";
}

function download(name: string, html: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type Modal =
  | { kind: "pay" }
  | { kind: "preview" }
  | { kind: "changes"; messageId: string }
  | { kind: "brief" }
  | { kind: "new" };

export function WorkspaceApp({ locale, ui, names, account, concept, projects, project, available, draftPending, openNew, notice, links }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"conversation" | "brief" | "files" | "proposals" | "milestones">("conversation");
  const [modal, setModal] = useState<Modal | null>(openNew ? { kind: "new" } : null);
  const [showRail, setShowRail] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, startSending] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [claiming, setClaiming] = useState(draftPending);
  const fileInput = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const projectId = project?.id ?? null;
  const track: ProjectTrack = project?.track ?? "creation";
  const credits = (count: number) => format(pluralForm(ui.cards.credits, count), { count: formatNumber(count, locale) });

  // A different project: its conversation, the composer empty.
  const [shownId, setShownId] = useState(projectId);
  if (shownId !== projectId) {
    setShownId(projectId);
    setTab("conversation");
    setDraft("");
    setShowRail(false);
  }

  // The funnel's draft, saved before sign-up, becomes a project in this workspace (lib/website-projects/draft-actions.ts).
  // Once per mount, even when an effect runs twice: the second claim would find the draft gone.
  const claimStarted = useRef(false);
  useEffect(() => {
    if (!draftPending || claimStarted.current) return;
    claimStarted.current = true;
    void claimWebsiteDraft()
      .then((result) => {
        if (result.ok) {
          toast.success(ui.toasts.claimed);
          router.replace(`/website-projects?project=${encodeURIComponent(result.id)}`);
        } else if (result.error) toast.error(result.error);
        router.refresh();
      })
      .finally(() => setClaiming(false));
  }, [draftPending, router, ui.toasts.claimed]);

  // The team's messages are read once the conversation is on screen.
  const unread = projects.find((p) => p.id === projectId)?.unread ?? 0;
  useEffect(() => {
    if (projectId && unread > 0) void markProjectRead(projectId);
  }, [projectId, unread]);

  // New messages arrive without a reload.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !modal) router.refresh();
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [router, modal]);

  // The latest message in view, as a chat opens.
  const messageCount = project?.messages.length ?? 0;
  useEffect(() => {
    const scroll = () => {
      if (tab === "conversation" && log.current) log.current.scrollTop = log.current.scrollHeight;
    };
    scroll();
    const frame = requestAnimationFrame(() => window.setTimeout(scroll, 150));
    return () => cancelAnimationFrame(frame);
  }, [projectId, messageCount, tab]);

  const close = () => setModal(null);
  const statusName = (p: { track: ProjectTrack; stage: number; status: string }) => (p.status === "declined" ? ui.declined : (names.statuses[p.track][p.stage] ?? ""));
  const stageNames = names.stages[track];
  const closed = project ? project.status === "fulfilled" || project.status === "declined" : true;
  const openQuote = project?.messages.find((m) => m.kind === "quote" && m.status === "open") ?? null;
  const payable = Boolean(openQuote && project && (project.status === "quoted" || project.status === "quote_requested") && project.creditCost);
  const siteTypeName = (p: { siteType: string | null }) => (p.siteType ? names.siteTypes[p.siteType as keyof typeof names.siteTypes] : "");

  function previewHtml(p: ProjectDetail): string {
    if (p.track === "improvements") {
      const focus = (IMPROVEMENT_FOCUS as readonly string[]).includes(p.siteType ?? "") ? (p.siteType as ImprovementFocus) : "review";
      return reviewPlanHtml(focus, { domain: p.domain ?? "", request: p.brief, lang: locale }, concept.improvements);
    }
    const type = (CREATION_TYPES as readonly string[]).includes(p.siteType ?? "") ? (p.siteType as CreationType) : "business";
    return conceptHtml(type, { name: p.name, idea: p.brief, lang: locale }, concept.creation);
  }

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!project || !draft.trim()) return;
    const body = draft;
    startSending(async () => {
      const result = await sendProjectMessage(project.id, body);
      if (!result.ok) return void toast.error(result.error);
      setDraft("");
      toast.success(ui.toasts.sent);
      router.refresh();
    });
  }

  function onComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  async function attach(files: FileList | null) {
    if (!project || !files?.length) return;
    setUploading(true);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        const checked = checkProjectFile(file);
        if (!checked.ok) {
          toast.error(`${file.name}: ${checked.reason === "size" ? names.errors.fileSize : checked.reason === "type" ? names.errors.fileType : names.errors.fileName}`);
          continue;
        }
        const prepared = await prepareProjectUpload(project.id, { name: file.name, type: checked.contentType, size: file.size });
        if (!prepared.ok) {
          toast.error(prepared.error);
          continue;
        }
        const put = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "content-type": prepared.contentType }, body: file }).catch(() => null);
        if (!put?.ok) {
          toast.error(file.name);
          continue;
        }
        const finished = await finishProjectUpload(prepared.fileId);
        if (!finished.ok) toast.error(finished.error);
        else added += 1;
      }
      if (added) toast.success(ui.toasts.attached);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    }
  }

  async function approve(messageId: string) {
    const result = await answerProjectApproval(messageId, { approve: true });
    if (!result.ok) return void toast.error(result.error);
    toast.success(ui.approval.approvedToast);
    router.refresh();
  }

  const header = (
    <>
      <div className={a.appBreadcrumb}>
        {ui.breadcrumb} <Ico name="chevron" className={a.ico} /> {ui.crumb}
      </div>
      <div className={a.workspaceTitle}>
        <div>
          <h1>{ui.title[track]}</h1>
          <p>{ui.subtitle[track]}</p>
        </div>
        <div className={a.row}>
          <button type="button" className={cx(a.btn, a.outline)} onClick={() => setModal({ kind: "new" })}>
            <Ico name="plus" className={a.ico} /> {ui.newProject}
          </button>
          {projects.length > 1 && project ? (
            <select
              className={w.projectSwitch}
              aria-label={ui.switchProject}
              value={project.id}
              onChange={(event) => router.push(`/website-projects?project=${encodeURIComponent(event.target.value)}`)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.unread ? ` (${p.unread})` : ""}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <div className={w.root}>
      {notice}
      {header}
      {!project ? (
        <div className={a.workspace} style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
          <section className={a.conversation}>
            {claiming ? (
              <div className={w.claiming} role="status">
                {ui.toasts.claiming}
              </div>
            ) : (
              <div className={a.tabPanel}>
                <h3>{ui.empty.title}</h3>
                <p>{ui.empty.body}</p>
                <div className={a.row} style={{ flexWrap: "wrap" }}>
                  <Link className={a.btn} href={links.creation}>
                    <Ico name="globe" className={a.ico} /> {ui.empty.creation}
                  </Link>
                  <Link className={cx(a.btn, a.outline)} href={links.improvements}>
                    <Ico name="wrench" className={a.ico} /> {ui.empty.improvements}
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className={cx(a.workspace, showRail && a.showRail)}>
          <section className={a.conversation} aria-label={ui.tabs.conversation}>
            <div className={a.channelHead}>
              <div className={a.row}>
                <span className={cx(a.avatar, a.client)}>{initials(project.name)}</span>
                <div style={{ minWidth: 0 }}>
                  <b>{project.name}</b>
                  <small>
                    {siteTypeName(project)} &middot; {project.reference}
                  </small>
                </div>
              </div>
              <div className={a.row}>
                <span className={cx(a.pill, project.stage === FINAL_STAGE ? a.green : project.status === "declined" ? null : a.orange)}>{statusName(project)}</span>
                <button type="button" className={cx(a.iconbtn, a.mobileRail)} title={ui.projectDetails} aria-label={ui.projectDetails} onClick={() => setShowRail((open) => !open)}>
                  <Ico name="panel" className={a.ico} />
                </button>
              </div>
            </div>
            <nav className={a.channelTabs} aria-label={ui.crumb}>
              {(["conversation", "brief", "files", "proposals", "milestones"] as const).map((id) => (
                <button key={id} type="button" className={cx(tab === id && a.active)} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
                  {ui.tabs[id]}
                  {id === "proposals" && payable ? (
                    <span title={ui.tabs.pending}>
                      {" ·"}
                      <span className={a.srOnly}>{ui.tabs.pending}</span>
                    </span>
                  ) : null}
                </button>
              ))}
            </nav>
            <div className={a.channelContent} ref={log}>
              {tab === "conversation" ? (
                <div className={a.chatLog}>
                  <div className={a.chatDate}>
                    <ClientText>{() => format(ui.chatDate, { date: project.createdAt.toLocaleDateString(locale, { month: "short", day: "numeric" }) })}</ClientText>
                  </div>
                  {project.messages.map((m) => (
                    <Fragment key={m.id}>{messageRow(m)}</Fragment>
                  ))}
                </div>
              ) : tab === "brief" ? (
                <div className={a.tabPanel}>
                  <h3>{ui.brief.title}</h3>
                  <p>{ui.brief.body}</p>
                  <Info label={ui.brief.name} value={project.name} />
                  <Info label={ui.brief.type[track]} value={siteTypeName(project) || "-"} />
                  <Info label={ui.brief.idea[track]} value={project.brief} />
                  {project.requirements ? <Info label={ui.brief.requirements} value={project.requirements} /> : null}
                  <Info label={ui.brief.domain[track]} value={project.domain || ui.brief.toDecide} />
                  <button type="button" className={cx(a.btn, a.outline)} onClick={() => setModal({ kind: "brief" })} disabled={closed}>
                    <Ico name="edit" className={a.ico} /> {ui.brief.edit}
                  </button>
                </div>
              ) : tab === "files" ? (
                <div className={a.tabPanel}>
                  <div className={a.spread}>
                    <h3>{ui.files.title}</h3>
                    <button type="button" className={a.btn} onClick={() => fileInput.current?.click()} disabled={uploading || closed}>
                      <Ico name="paperclip" className={a.ico} /> {ui.files.attach}
                    </button>
                  </div>
                  <p>{ui.files.body}</p>
                  {project.files.length ? project.files.map((f) => <Fragment key={f.id}>{fileCard(f)}</Fragment>) : <div className={a.empty}>{ui.files.empty}</div>}
                </div>
              ) : tab === "proposals" ? (
                <div className={a.tabPanel}>
                  <div className={a.spread}>
                    <h3>{ui.proposals.title}</h3>
                  </div>
                  <p>{ui.proposals.body}</p>
                  {project.messages.some((m) => m.kind === "quote") ? (
                    project.messages.filter((m) => m.kind === "quote").map((m) => <Fragment key={m.id}>{messageCard(m)}</Fragment>)
                  ) : (
                    <div className={a.empty}>{ui.proposals.empty}</div>
                  )}
                </div>
              ) : (
                <div className={a.tabPanel}>
                  <div className={a.spread}>
                    <h3>{ui.milestones.title}</h3>
                  </div>
                  <p>{ui.milestones.body[track]}</p>
                  {stageNames.map((name, i) => {
                    const done = i < project.stage || project.stage === FINAL_STAGE;
                    const current = !done && i === project.stage;
                    return (
                      <div key={name} className={a.infoCard}>
                        <div className={cx(a.milestone, done && a.done, current && a.current)}>
                          <span className={a.msDot}>{done ? <Ico name="check" className={a.ico} /> : i + 1}</span>
                          <b>{name}</b>
                          <span style={{ marginLeft: "auto" }}>{done ? ui.milestones.complete : current ? ui.milestones.current : ui.milestones.upcoming}</span>
                        </div>
                      </div>
                    );
                  })}
                  {project.messages
                    .filter((m) => m.kind === "progress" && m.title !== "brief")
                    .map((m) => (
                      <Fragment key={m.id}>{messageCard(m)}</Fragment>
                    ))}
                </div>
              )}
            </div>
            {tab === "conversation" ? (
              <>
                {track === "improvements" ? (
                  <div className={w.passwordNote} role="note">
                    <Ico name="lock" /> {ui.composer.passwords}
                  </div>
                ) : null}
                <form className={a.composer} onSubmit={send}>
                  <div className={a.composeBox}>
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={onComposerKey}
                      aria-label={ui.composer.placeholder}
                      maxLength={MAX_MESSAGE_LENGTH}
                      placeholder={ui.composer.placeholder}
                      disabled={closed}
                    />
                    <div className={a.composeTools}>
                      <div className={a.row}>
                        <button
                          type="button"
                          className={a.iconbtn}
                          title={ui.composer.attach}
                          aria-label={ui.composer.attach}
                          onClick={() => fileInput.current?.click()}
                          disabled={uploading || closed}
                        >
                          <Ico name="paperclip" className={a.ico} />
                        </button>
                        {uploading ? <small>{ui.composer.uploading}</small> : null}
                      </div>
                      <button className={a.btn} type="submit" disabled={sending || !draft.trim() || closed}>
                        {ui.composer.send} <Ico name="send" className={a.ico} />
                      </button>
                    </div>
                  </div>
                  <div className={a.composerFoot}>
                    <span>{ui.composer.private}</span>
                    <span>{ui.composer.keys}</span>
                  </div>
                </form>
              </>
            ) : null}
            <input ref={fileInput} type="file" hidden multiple accept={PROJECT_FILE_ACCEPT} onChange={(event) => void attach(event.target.files)} />
          </section>

          <aside className={a.projectRail} aria-label={ui.projectDetails}>
            <div className={a.railSection}>
              <h4>
                {ui.projectDetails}{" "}
                <button type="button" className={cx(a.iconbtn, a.mobileRail)} aria-label={ui.closeDetails} onClick={() => setShowRail(false)}>
                  <Ico name="close" className={a.ico} />
                </button>
              </h4>
              <span className={cx(a.pill, project.stage === FINAL_STAGE ? a.green : project.status === "declined" ? null : a.orange)}>{statusName(project)}</span>
              <div className={a.projectName}>{project.name}</div>
              <p>
                {project.finalUrl ? (
                  <a href={project.finalUrl} target="_blank" rel="noopener noreferrer nofollow">
                    {project.domain || project.finalUrl}
                  </a>
                ) : (
                  project.domain || ui.rail.domainMissing[track]
                )}
              </p>
            </div>
            <div className={a.railSection}>
              <h4>
                {ui.rail.journey} <span className={a.muted}>{Math.round(((project.stage + 1) / stageNames.length) * 100)}%</span>
              </h4>
              <div className={a.railProgress}>
                <i style={{ width: `${Math.round(((project.stage + 1) / stageNames.length) * 100)}%` }} />
              </div>
              {stageNames.map((name, i) => {
                const done = i < project.stage || project.stage === FINAL_STAGE;
                return (
                  <div key={name} className={cx(a.milestone, done && a.done, !done && i === project.stage && a.current)}>
                    <span className={a.msDot}>{done ? <Ico name="check" className={a.ico} /> : i + 1}</span>
                    {name}
                  </div>
                );
              })}
            </div>
            {project.stage >= 2 ? (
              track === "creation" ? (
                <div className={a.railSection}>
                  <h4>{ui.rail.concept.creation}</h4>
                  <div className={a.miniPreview} dangerouslySetInnerHTML={{ __html: artworkSvg(project.siteType, `rail${project.id}`) }} />
                  <button type="button" className={a.railAction} onClick={() => setModal({ kind: "preview" })}>
                    <Ico name="monitor" className={a.ico} /> {ui.rail.openConcept.creation} <Ico name="chevron" className={a.ico} />
                  </button>
                </div>
              ) : (
                <div className={a.railSection}>
                  <h4>{ui.rail.concept.improvements}</h4>
                  <p>{concept.improvements.focus[(project.siteType as ImprovementFocus) in concept.improvements.focus ? (project.siteType as ImprovementFocus) : "review"].goal}</p>
                  <button type="button" className={a.railAction} onClick={() => setModal({ kind: "preview" })}>
                    <Ico name="search" className={a.ico} /> {ui.rail.openConcept.improvements} <Ico name="chevron" className={a.ico} />
                  </button>
                </div>
              )
            ) : null}
            <div className={a.railSection}>
              <h4>{ui.rail.team}</h4>
              <div className={a.row}>
                <span className={cx(a.avatar, a.team)}>R</span>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 12 }}>{project.assignee || names.teamName}</b>
                  <p>{ui.rail.teamRole[track]}</p>
                </div>
              </div>
            </div>
            {project.status === "declined" ? (
              <div className={a.railSection}>
                <h4>{ui.rail.declinedTitle}</h4>
                <p>{project.declineReason}</p>
              </div>
            ) : project.stage === FINAL_STAGE ? (
              <div className={a.railSection} data-ready-to-grow>
                <h4>{ui.rail.growTitle}</h4>
                <p>{ui.rail.growBody[track]}</p>
                <Link className={cx(a.btn, a.small)} style={{ marginTop: 10 }} href={links.pricing}>
                  {ui.rail.growCta} <Ico name="up" className={a.ico} />
                </Link>
              </div>
            ) : null}
          </aside>
        </div>
      )}

      {modal ? (
        <Modals
          modal={modal}
          close={close}
          project={project}
          ui={ui}
          track={track}
          available={available}
          credits={credits}
          previewHtml={project ? previewHtml(project) : ""}
          links={links}
          locale={locale}
          account={account}
          redesign={openNew === "redesign"}
        />
      ) : null}
    </div>
  );

  /* ------------------------------------------------- rows and cards (closures over the copy) */

  function fileCard(file: ProjectFileView) {
    return (
      <div className={a.messageCard}>
        <div className={a.fileRow}>
          <Ico name="file" className={a.ico} />
          <div>
            <b>{file.name}</b>
            <small>
              {(file.size / 1024).toFixed(1)} KB &middot; {file.contentType}
            </small>
          </div>
          {file.href ? (
            <a className={cx(a.btn, a.outline)} href={file.href} aria-label={`${ui.cards.downloadFile}: ${file.name}`} rel="noopener">
              <Ico name="download" className={a.ico} />
            </a>
          ) : (
            <small>{ui.cards.fileGone}</small>
          )}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed picture: next/image cannot fetch it */}
        {file.previewHref ? <img alt={file.name} src={file.previewHref} loading="lazy" /> : null}
      </div>
    );
  }

  function messageRow(m: ProjectMessageView) {
    if (!project) return null;
    const team = m.author !== "client";
    const name = m.author === "system" ? "RepGet" : team ? m.authorName || names.teamName : project.name;
    return (
      <article className={a.message}>
        <span className={cx(a.avatar, team ? a.team : a.client)}>{team ? "R" : initials(project.name)}</span>
        <div className={a.messageBody}>
          <div className={a.messageHeader}>
            <b>{name}</b>
            <small>
              <ClientText>{() => m.createdAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</ClientText>
            </small>
          </div>
          {m.body && m.kind !== "progress" ? <div className={a.messageText}>{m.body}</div> : null}
          {messageCard(m)}
        </div>
      </article>
    );
  }

  function messageCard(m: ProjectMessageView) {
    if (!project) return null;
    if (m.kind === "file") return m.file ? fileCard(m.file) : <div className={a.messageCard}><p>{ui.cards.fileGone}</p></div>;
    if (m.kind === "concept") {
      return (
        <div className={a.messageCard}>
          <div className={a.cardtop}>
            <Ico name="layout" className={a.ico} /> {ui.cards.concept[track]}
          </div>
          <h4>{format(ui.cards.conceptTitle[track], { name: project.name })}</h4>
          <p>{ui.cards.conceptBody[track]}</p>
          <div className={a.cardActions}>
            <button type="button" className={a.btn} onClick={() => setModal({ kind: "preview" })}>
              {ui.cards.openConcept[track]} <Ico name="up" className={a.ico} />
            </button>
            <button type="button" className={cx(a.btn, a.outline)} onClick={() => download(`${slug(project.name)}-${track === "creation" ? "concept" : "review-plan"}.html`, previewHtml(project))}>
              <Ico name="download" className={a.ico} /> {ui.cards.download[track]}
            </button>
          </div>
        </div>
      );
    }
    if (m.kind === "quote") {
      const label = m.status === "paid" ? ui.cards.paid : m.status === "replaced" ? ui.cards.replaced : ui.cards.awaiting;
      return (
        <div className={a.messageCard} data-quote={m.status ?? ""}>
          <div className={a.cardtop}>
            <Ico name="coins" className={a.ico} /> {ui.cards.proposal}{" "}
            <span className={cx(a.pill, m.status === "paid" ? a.green : m.status === "open" ? a.orange : null)}>{label}</span>
          </div>
          <h4>{m.title || ui.cards.proposal}</h4>
          <p style={{ whiteSpace: "pre-line" }}>{m.details}</p>
          <div className={a.price}>
            {formatNumber(m.credits ?? 0, locale)} <small>{ui.cards.creditsWord}</small>
          </div>
          <p>{m.status === "paid" ? ui.cards.paidNote : m.status === "replaced" ? ui.cards.replacedNote : ui.cards.oneTime}</p>
          {m.status === "open" && payable ? (
            <div className={a.cardActions}>
              <button type="button" className={a.btn} onClick={() => setModal({ kind: "pay" })}>
                {ui.cards.reviewPay} <Ico name="arrow" className={a.ico} />
              </button>
            </div>
          ) : null}
        </div>
      );
    }
    if (m.kind === "approval") {
      return (
        <div className={a.messageCard}>
          <div className={a.cardtop}>
            <Ico name="checkcircle" className={a.ico} /> {ui.cards.review}{" "}
            <span className={cx(a.pill, m.status === "approved" ? a.green : a.orange)}>
              {m.status === "approved" ? ui.cards.approved : m.status === "revision" ? ui.cards.changes : ui.cards.pending}
            </span>
          </div>
          <h4>{m.title}</h4>
          <p style={{ whiteSpace: "pre-line" }}>{m.details || ui.cards.reviewDefault[track]}</p>
          {m.response ? <p>{format(ui.cards.yourAnswer, { answer: m.response })}</p> : null}
          <div className={a.cardActions}>
            <button type="button" className={cx(a.btn, a.outline)} onClick={() => setModal({ kind: "preview" })}>
              {ui.cards.viewConcept[track]} <Ico name="up" className={a.ico} />
            </button>
            {m.status === "pending" ? (
              <>
                <button type="button" className={a.btn} onClick={() => void approve(m.id)}>
                  {ui.cards.approve}
                </button>
                <button type="button" className={cx(a.btn, a.outline)} onClick={() => setModal({ kind: "changes", messageId: m.id })}>
                  {ui.cards.requestChanges}
                </button>
              </>
            ) : null}
          </div>
        </div>
      );
    }
    if (m.kind === "progress") {
      if (m.title === "brief") return <div className={a.messageText}>{ui.cards.briefUpdated}</div>;
      const payment = m.author === "system" && m.credits;
      return (
        <div className={a.messageCard}>
          <div className={a.cardtop}>
            <Ico name={payment ? "coins" : "chart"} className={a.ico} /> {payment ? ui.cards.paymentTitle : ui.cards.update}
          </div>
          <h4>{stageNames[m.stage ?? project.stage]}</h4>
          <p style={{ whiteSpace: "pre-line" }}>{payment ? format(ui.cards.paymentBody, { credits: credits(m.credits ?? 0) }) : m.details || ui.cards.updateDefault}</p>
        </div>
      );
    }
    if (m.kind === "handover") {
      return (
        <div className={a.messageCard}>
          <div className={a.cardtop}>
            <Ico name="rocket" className={a.ico} /> {ui.cards.handover[track]}
          </div>
          <h4>{stageNames[FINAL_STAGE]}</h4>
          {m.title ? (
            <p>
              <a href={m.title} target="_blank" rel="noopener noreferrer nofollow" style={{ textDecoration: "underline" }}>
                {ui.cards.visit}
              </a>
            </p>
          ) : null}
          <p style={{ whiteSpace: "pre-line" }}>{m.details}</p>
        </div>
      );
    }
    return null;
  }
}


function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className={a.infoCard}>
      <b>{label}</b>
      <p style={{ whiteSpace: "pre-line" }}>{value}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ modals */

function ModalFrame({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input,textarea,select,button[data-close]")?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <div className={a.modalback} onClick={(event) => event.target === event.currentTarget && close()}>
      <div ref={box} className={a.modal} role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 900 } : undefined}>
        <div className={a.spread}>
          <h2>{title}</h2>
          <button type="button" className={a.iconbtn} data-close aria-label="Close" onClick={close}>
            <Ico name="close" className={a.ico} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Modals({
  modal,
  close,
  project,
  ui,
  track,
  available,
  credits,
  previewHtml,
  links,
  locale,
  account,
  redesign,
}: {
  modal: Modal;
  close: () => void;
  project: ProjectDetail | null;
  ui: WorkspaceUiCopy;
  track: ProjectTrack;
  available: number;
  credits: (count: number) => string;
  previewHtml: string;
  links: Props["links"];
  locale: Locale;
  account: Props["account"];
  redesign: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<"redesign" | null>(redesign ? "redesign" : null);

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) return setError(result.error ?? "");
      toast.success(done);
      close();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (modal.kind === "new") {
    return (
      <ModalFrame title={ui.newProject_.title} close={close}>
        <p>{ui.newProject_.body}</p>
        <div className={w.choice}>
          <Link href={links.creation} onClick={close}>
            <b>{ui.newProject_.creation[0]}</b>
            <span>{ui.newProject_.creation[1]}</span>
          </Link>
          <Link href={links.improvements} onClick={close}>
            <b>{ui.newProject_.improvements[0]}</b>
            <span>{ui.newProject_.improvements[1]}</span>
          </Link>
          <button type="button" aria-pressed={choice === "redesign"} onClick={() => setChoice("redesign")}>
            <b>{ui.newProject_.redesign[0]}</b>
            <span>{ui.newProject_.redesign[1]}</span>
          </button>
        </div>
        {choice === "redesign" ? (
          <form
            style={{ marginTop: 14 }}
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void run(
                () =>
                  startWebsiteProject({
                    kind: "redesign",
                    requestKey: crypto.randomUUID(),
                    name: String(data.get("name") ?? ""),
                    siteType: "business",
                    brief: String(data.get("brief") ?? ""),
                    domain: String(data.get("domain") ?? ""),
                    contactName: account.name,
                    contactEmail: account.email,
                  }).then((result) => {
                    if (result.ok) router.push(`/website-projects?project=${encodeURIComponent(result.id)}`);
                    return result;
                  }),
                ui.toasts.created,
              );
            }}
          >
            <Field label={ui.newProject_.redesignName} name="name" required maxLength={120} />
            <Field label={ui.newProject_.redesignUrl} name="domain" required placeholder="example.com" inputMode="url" />
            <div className={a.field}>
              <label htmlFor="mf-brief">{ui.newProject_.redesignBrief}</label>
              <textarea id="mf-brief" name="brief" required minLength={20} maxLength={4000} placeholder={ui.newProject_.redesignBriefPlaceholder} />
            </div>
            {error ? <p className={a.modalError}>{error}</p> : null}
            <div className={a.modalActions}>
              <button type="button" className={cx(a.btn, a.outline)} onClick={close}>
                {ui.newProject_.cancel}
              </button>
              <button className={a.btn} type="submit" disabled={busy}>
                {ui.newProject_.redesignSubmit}
              </button>
            </div>
          </form>
        ) : null}
      </ModalFrame>
    );
  }

  if (!project) return null;

  if (modal.kind === "pay") {
    const cost = project.creditCost ?? 0;
    const missing = quoteShortfall(cost, available);
    return (
      <ModalFrame title={ui.pay.title} close={close}>
        <p>
          <b>{project.quoteTitle || ui.cards.proposal}</b>
          <br />
          <span style={{ whiteSpace: "pre-line" }}>{project.scope}</span>
        </p>
        <div className={cx(a.infoCard, w.payRows)}>
          <div className={a.spread}>
            <span>{ui.pay.required}</span>
            <b>{formatNumber(cost, locale)}</b>
          </div>
          <div className={a.spread}>
            <span>{ui.pay.balance}</span>
            <b>{formatNumber(available, locale)}</b>
          </div>
          {missing ? (
            <div className={a.spread} data-missing>
              <span>{ui.pay.missing}</span>
              <b>{formatNumber(missing, locale)}</b>
            </div>
          ) : null}
        </div>
        <p>{ui.pay.note}</p>
        {error ? <p className={a.modalError}>{error}</p> : null}
        <div className={a.modalActions}>
          <button type="button" className={cx(a.btn, a.outline)} onClick={close}>
            {ui.pay.cancel}
          </button>
          {missing && project.quoteRevision ? (
            <Link className={a.btn} href={quoteTopUpHref(project.id, project.quoteRevision)}>
              {format(ui.pay.buy, { credits: credits(missing) })}
            </Link>
          ) : (
            <button
              type="button"
              className={a.btn}
              disabled={busy}
              onClick={() => void run(() => payWebsiteProject(project.id, cost).then((r) => (r.ok ? { ok: true } : { ok: false, error: r.error })), ui.pay.paid)}
            >
              {format(ui.pay.accept, { credits: credits(cost) })}
            </button>
          )}
        </div>
      </ModalFrame>
    );
  }

  if (modal.kind === "preview") {
    return (
      <ModalFrame title={ui.preview.title[track]} close={close} wide>
        <p>{format(ui.preview.body[track], { name: project.name })}</p>
        <iframe className={w.previewIframe} title={ui.preview.title[track]} sandbox="" srcDoc={previewHtml} />
        <div className={a.modalActions}>
          <button type="button" className={cx(a.btn, a.outline)} onClick={() => download(`${slug(project.name)}-${track === "creation" ? "concept" : "review-plan"}.html`, previewHtml)}>
            <Ico name="download" className={a.ico} /> {ui.cards.download[track]}
          </button>
          <button type="button" className={a.btn} onClick={close}>
            {ui.preview.close}
          </button>
        </div>
      </ModalFrame>
    );
  }

  if (modal.kind === "changes") {
    return (
      <ModalFrame title={ui.approval.changesTitle} close={close}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const feedback = String(new FormData(event.currentTarget).get("feedback") ?? "");
            void run(() => answerProjectApproval(modal.messageId, { approve: false, feedback }), ui.approval.sentToast);
          }}
        >
          <div className={a.field}>
            <label htmlFor="mf-feedback">{ui.approval.feedback}</label>
            <textarea id="mf-feedback" name="feedback" required maxLength={4000} placeholder={ui.approval.feedbackPlaceholder} />
          </div>
          {error ? <p className={a.modalError}>{error}</p> : null}
          <div className={a.modalActions}>
            <button type="button" className={cx(a.btn, a.outline)} onClick={close}>
              {ui.cancel}
            </button>
            <button className={a.btn} type="submit" disabled={busy}>
              {ui.approval.send}
            </button>
          </div>
        </form>
      </ModalFrame>
    );
  }

  // Edit brief
  return (
    <ModalFrame title={ui.edit.title} close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void run(
            () => updateProjectBrief(project.id, { name: String(data.get("name") ?? ""), brief: String(data.get("brief") ?? ""), domain: String(data.get("domain") ?? "") || null }),
            ui.edit.saved,
          );
        }}
      >
        <Field label={ui.edit.name} name="name" required maxLength={120} defaultValue={project.name} />
        <div className={a.field}>
          <label htmlFor="mf-brief">{ui.edit.idea[track]}</label>
          <textarea id="mf-brief" name="brief" required minLength={20} maxLength={4000} defaultValue={project.brief} />
        </div>
        <Field label={ui.edit.domain[track]} name="domain" placeholder="example.com" defaultValue={project.domain ?? ""} />
        {error ? <p className={a.modalError}>{error}</p> : null}
        <div className={a.modalActions}>
          <button type="button" className={cx(a.btn, a.outline)} onClick={close}>
            {ui.cancel}
          </button>
          <button className={a.btn} type="submit" disabled={busy}>
            {ui.edit.save}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

function Field({ label, name, ...input }: { label: string; name: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={a.field}>
      <label htmlFor={`mf-${name}`}>{label}</label>
      <input id={`mf-${name}`} name={name} {...input} />
    </div>
  );
}

