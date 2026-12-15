"use client";

import Link from "next/link";
import { ClientText } from "@/components/client-text";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { toast } from "sonner";

import { setTheme, useDarkTheme } from "@/components/theme-toggle";
import {
  adminAssign,
  adminCompleteHandover,
  adminDecline,
  adminFinishUpload,
  adminPrepareUpload,
  adminRequestApproval,
  adminSendMessage,
  adminSetQuote,
  adminUpdateBrief,
  adminUpdateStage,
} from "@/lib/website-projects/admin";
import { artworkSvg, CREATION_TYPE_DATA, IMPROVEMENT_FOCUS_DATA } from "@/lib/website-projects/mockup-data";
import type { InboxProject } from "@/lib/website-projects/service";
import {
  checkProjectFile,
  FINAL_STAGE,
  PROJECT_FILE_ACCEPT,
  PROPOSAL_STAGE,
  SITE_TYPE_NAMES_EN,
  STAGE_NAMES_EN,
  STATUS_NAMES_EN,
  type AdminProjectDetail,
  type ProjectFileView,
  type ProjectMessageView,
  type ProjectTrack,
} from "@/lib/website-projects/workspace-shared";

import { Ico, type IconName } from "./icons";
import s from "./projects.module.css";

/**
 * Admin -> Website projects (Dec 8 ticket: "we update the admin dashboard for
 * website creation so we can chat easy with new requests arriving"): the
 * mockups' admin view, ported 1:1 - project inbox with search and filters,
 * the project conversation with its composer (send, attach, internal note)
 * and tabs, and the project rail with its actions. Every action is a server
 * action in lib/website-projects/admin.ts; the page is read again after each,
 * and every 20 seconds while it is in view, so new messages arrive on their own.
 */

export type AppView = "all" | "improvements";

type Props = {
  view: AppView;
  inbox: InboxProject[];
  newCount: number;
  unreadCount: number;
  project: AdminProjectDetail | null;
};

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

function initials(name: string): string {
  // Words only: a dash or symbol between words is not an initial ("TEST – please ignore" came out "T–").
  const parts = name.trim().split(/\s+/).filter((part) => /^[\p{L}\p{N}]/u.test(part));
  return ((parts[0]?.[0] ?? "R") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

function credits(count: number): string {
  return count.toLocaleString("en");
}

/** The words that differ between the two mockups, per track. */
const TRACK_WORDS: Record<
  ProjectTrack,
  {
    noDomain: string;
    studio: string;
    handover: string;
    typeLabel: string;
    ideaLabel: string;
    domainLabel: string;
    milestonesHelp: string;
    approvalTitle: string;
    approvalPlaceholder: string;
    approvalDefault: string;
    viewConcept: string;
    handoverTitle: string;
    handoverHelp: string;
    handoverButton: string;
    handoverToast: string;
    ideaField: string;
    domainField: string;
  }
> = {
  creation: {
    noDomain: "Domain to be decided",
    studio: "Website studio",
    handover: "Complete handover",
    typeLabel: "Website type",
    ideaLabel: "Business idea",
    domainLabel: "Desired domain",
    milestonesHelp: "Follow your project from your first brief to launch.",
    approvalTitle: "Request design approval",
    approvalPlaceholder: "Homepage design - V1",
    approvalDefault: "Review the current concept and share your feedback.",
    viewConcept: "View concept",
    handoverTitle: "Complete website handover",
    handoverHelp: "Mark this project as launched and share the handover information. The client is told by email.",
    handoverButton: "Mark as launched",
    handoverToast: "Project marked as launched.",
    ideaField: "Your idea",
    domainField: "Desired domain (optional)",
  },
  improvements: {
    noDomain: "Website not specified",
    studio: "Website improvements",
    handover: "Complete project",
    typeLabel: "Improvement focus",
    ideaLabel: "Requested improvements",
    domainLabel: "Existing website",
    milestonesHelp: "Follow your project from the initial request to verified completion.",
    approvalTitle: "Request improvement approval",
    approvalPlaceholder: "Mobile layout improvements",
    approvalDefault: "Review the proposed changes and share your feedback.",
    viewConcept: "View review plan",
    handoverTitle: "Complete improvement project",
    handoverHelp: "Mark the improvement project as completed and share the verification notes. The client is told by email.",
    handoverButton: "Mark as completed",
    handoverToast: "Project marked as completed.",
    ideaField: "Requested improvements",
    domainField: "Existing website (optional)",
  },
};

type ModalKind =
  | "proposal"
  | "progress"
  | "stage"
  | "approval"
  | "handover"
  | "assign"
  | "brief"
  | "decline"
  | "preview"
  | "settings"
  | "notifications";

export function ProjectsApp({ view, inbox, newCount, unreadCount, project }: Props) {
  const router = useRouter();
  const dark = useDarkTheme();
  const [tab, setTab] = useState<"conversation" | "brief" | "files" | "proposals" | "milestones">("conversation");
  const [internal, setInternal] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "new" | "active">("all");
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [showInbox, setShowInbox] = useState(false);
  const [showRail, setShowRail] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, startSending] = useTransition();
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const projectId = project?.id ?? null;
  const track: ProjectTrack = project?.track ?? (view === "improvements" ? "improvements" : "creation");
  const words = TRACK_WORDS[track];

  // A different project: back to its conversation, the composer empty, not a note.
  const [shownId, setShownId] = useState(projectId);
  if (shownId !== projectId) {
    setShownId(projectId);
    setTab("conversation");
    setInternal(false);
    setDraft("");
    setShowInbox(false);
    setShowRail(false);
  }

  // New messages arrive without a reload: the page is read again while it is in view.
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
    // Again once pictures and fonts have laid out.
    const frame = requestAnimationFrame(() => window.setTimeout(scroll, 150));
    return () => cancelAnimationFrame(frame);
  }, [projectId, messageCount, tab]);

  const listed = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inbox.filter(
      (p) =>
        (filter === "all" ||
          (filter === "new" && p.stage === 0 && p.status !== "declined") ||
          (filter === "active" && p.stage > 0 && p.stage < FINAL_STAGE && p.status !== "declined")) &&
        (!q || [p.name, p.domain ?? "", p.reference, p.organizationName, p.contactEmail].join(" ").toLowerCase().includes(q)),
    );
  }, [inbox, query, filter]);

  const viewQuery = view === "improvements" ? "kind=improvements&" : "";
  const hrefFor = (id: string) => `/admin/website-projects?${viewQuery}project=${id}`;

  function statusName(p: { track: ProjectTrack; stage: number; status: string }): string {
    if (p.status === "declined") return "Declined";
    return STATUS_NAMES_EN[p.track][p.stage] ?? "";
  }
  const stageNames = STAGE_NAMES_EN[track];

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!project || !draft.trim()) return;
    const body = draft;
    const asNote = internal;
    startSending(async () => {
      const result = await adminSendMessage(project.id, body, asNote);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDraft("");
      toast.success(asNote ? "Internal note saved." : "Message sent.");
      router.refresh();
    });
  }

  function onComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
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
          toast.error(checked.reason === "size" ? `${file.name}: files can be up to 10 MB.` : checked.reason === "type" ? `${file.name}: only pictures, PDF, Word and ZIP files.` : `${file.name}: rename the file and try again.`);
          continue;
        }
        const prepared = await adminPrepareUpload(project.id, { name: file.name, type: checked.contentType, size: file.size, internal });
        if (!prepared.ok) {
          toast.error(prepared.error);
          continue;
        }
        const put = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "content-type": prepared.contentType }, body: file });
        if (!put.ok) {
          toast.error(`${file.name} could not be uploaded.`);
          continue;
        }
        const finished = await adminFinishUpload(prepared.fileId);
        if (!finished.ok) toast.error(finished.error);
        else added += 1;
      }
      if (added) toast.success(internal ? "Internal files added." : "Attachments added to the project.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    }
  }

  const sideButton = (label: string, icon: IconName, options: { href?: string; active?: boolean; onClick?: () => void }) =>
    options.href ? (
      <Link href={options.href} className={cx(s.sideBtn, options.active && s.active)} title={label} aria-current={options.active ? "page" : undefined}>
        <Ico name={icon} className={s.ico} />
        <span className={s.label}>{label}</span>
      </Link>
    ) : (
      <button type="button" className={cx(s.sideBtn, options.active && s.active)} title={label} onClick={options.onClick}>
        <Ico name={icon} className={s.ico} />
        <span className={s.label}>{label}</span>
      </button>
    );

  const openQuote = project?.messages.some((m) => m.kind === "quote" && m.status === "open") ?? false;
  const unpaid = project ? project.status === "quote_requested" || project.status === "quoted" : false;
  const closed = project ? project.status === "fulfilled" || project.status === "declined" : true;

  return (
    <div className={s.app}>
      <header className={s.appTop}>
        <div className={s.appBrand}>
          <Link href="/admin" aria-label="RepGet admin">
            {/* eslint-disable-next-line @next/next/no-img-element -- the mockup's logo, both themes, no layout shift */}
            <img className={s.logo} src="/images/repget-logo.png" alt="RepGet" width={92} height={23} />
            {/* eslint-disable-next-line @next/next/no-img-element -- the dark theme's copy */}
            <img className={s.logoDark} src="/images/repget-logo-light.png" alt="" aria-hidden="true" width={92} height={23} />
          </Link>
          <span className={s.creditBalance} title={project ? `${project.organizationName}: credits available` : "Client credits"}>
            {credits(project?.availableCredits ?? 0)} <Ico name="coins" className={s.ico} />
          </span>
          <span className={cx(s.pill, s.orange)}>Admin</span>
        </div>
        <div className={s.rightTools}>
          <Link className={cx(s.iconbtn, s.feedback)} href="/admin/feedback" title="Feedback">
            <Ico name="messages" className={s.ico} />
          </Link>
          <button type="button" className={s.iconbtn} aria-label="Switch theme" aria-pressed={dark} onClick={() => setTheme(dark ? "light" : "dark")}>
            <Ico name={dark ? "sun" : "moon"} className={s.ico} />
          </button>
          <button type="button" className={s.iconbtn} title="Project notifications" onClick={() => setModal("notifications")}>
            <Ico name="bell" className={s.ico} />
            {unreadCount > 0 ? <span className={s.bellCount}>{unreadCount}</span> : null}
          </button>
          <span className={cx(s.avatar, s.team)}>R</span>
        </div>
      </header>

      <aside className={s.appSidebar} aria-label="Website projects navigation">
        <div className={s.sideLabel}>Administration</div>
        {sideButton("Overview", "grid", { href: "/admin" })}
        {sideButton("Website requests", "inbox", { href: "/admin/website-projects", active: view === "all" })}
        {sideButton("Improvement requests", "flag", { href: "/admin/website-projects?kind=improvements", active: view === "improvements" })}
        {sideButton("Clients", "users", { href: "/admin/users" })}
        {sideButton("Credit transactions", "coins", { href: "/admin/credits" })}
        {sideButton("Settings", "settings", { onClick: () => setModal("settings") })}
        <div className={s.sidebarBottom}>
          <div className={s.projectMode}>
            <b>Project administration</b>
            Manage requests, proposals and delivery.
          </div>
        </div>
      </aside>

      <main className={s.appMain} id="admin-main">
        <div className={s.appBreadcrumb}>
          <Link href="/admin">Admin</Link> <Ico name="chevron" className={s.ico} /> {view === "improvements" ? "Website improvement projects" : "Website projects"}
        </div>
        <div className={s.workspaceTitle}>
          <div>
            <h1>{view === "improvements" ? "Website improvement projects" : "Website projects"}</h1>
            <p>{view === "improvements" ? "Manage website improvement requests and ongoing projects." : "Manage your website requests and ongoing projects."}</p>
          </div>
          <div className={s.row}>
            <a className={cx(s.btn, s.outline)} href={view === "improvements" ? "/website-improvements" : "/website-creation"} target="_blank" rel="noopener" title="Open the request page clients use">
              <Ico name="plus" className={s.ico} /> Request
            </a>
          </div>
        </div>

        <div className={cx(s.workspace, s.admin, showInbox && s.showInbox, showRail && s.showRail)}>
          <aside className={s.inbox} aria-label="Project inbox">
            <div className={cx(s.inboxHead, s.spread)}>
              <span>Project inbox</span>
              <span className={cx(s.pill, s.orange)}>{newCount} new</span>
            </div>
            <label className={s.inboxSearch}>
              <Ico name="search" className={s.ico} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects..." aria-label="Search projects" />
            </label>
            <div className={s.inboxFilter} role="group" aria-label="Filter projects">
              {(["all", "new", "active"] as const).map((x) => (
                <button key={x} type="button" className={cx(filter === x && s.active)} aria-pressed={filter === x} onClick={() => setFilter(x)}>
                  {x === "all" ? "All" : x === "new" ? "New" : "In progress"}
                </button>
              ))}
            </div>
            <div className={s.inboxList}>
              {listed.length ? (
                listed.map((p) => (
                  <Link key={p.id} href={hrefFor(p.id)} className={cx(s.inboxItem, p.id === projectId && s.active)} aria-current={p.id === projectId ? "true" : undefined} scroll={false}>
                    <span className={cx(s.avatar, s.client)}>{initials(p.name)}</span>
                    <span className={s.inboxInfo}>
                      <b>{p.name}</b>
                      <small>{p.siteType ? SITE_TYPE_NAMES_EN[p.siteType] : p.organizationName}</small>
                      <span className={cx(s.pill, p.stage === 0 && p.status !== "declined" && s.orange, p.stage === FINAL_STAGE && s.green)}>{statusName(p)}</span>
                    </span>
                    {p.unread > 0 ? (
                      <span className={s.unread} title={`${p.unread} unread from the client`}>
                        {p.unread}
                      </span>
                    ) : null}
                  </Link>
                ))
              ) : (
                <div className={s.empty}>No matching requests.</div>
              )}
            </div>
          </aside>

          <section className={s.conversation} aria-label="Project conversation">
            {project ? (
              <>
                <div className={s.channelHead}>
                  <div className={s.row}>
                    <button type="button" className={cx(s.iconbtn, s.mobileInbox)} aria-label="Open project inbox" onClick={() => setShowInbox((open) => !open)}>
                      <Ico name="menu" className={s.ico} />
                    </button>
                    <span className={cx(s.avatar, s.client)}>{initials(project.name)}</span>
                    <div style={{ minWidth: 0 }}>
                      <b>{project.name}</b>
                      <small>
                        {project.siteType ? SITE_TYPE_NAMES_EN[project.siteType] : project.kind} &middot; {project.reference}
                      </small>
                    </div>
                  </div>
                  <div className={s.row}>
                    <span className={cx(s.pill, project.stage === FINAL_STAGE ? s.green : project.status === "declined" ? null : s.orange)}>{statusName(project)}</span>
                    <button type="button" className={cx(s.iconbtn, s.mobileRail)} title="Project details" aria-label="Project details" onClick={() => setShowRail((open) => !open)}>
                      <Ico name="panel" className={s.ico} />
                    </button>
                  </div>
                </div>
                <nav className={s.channelTabs} aria-label="Project sections">
                  {(
                    [
                      ["conversation", "Conversation"],
                      ["brief", "Brief"],
                      ["files", "Files"],
                      ["proposals", "Proposals"],
                      ["milestones", "Milestones"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" className={cx(tab === id && s.active)} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
                      {label}
                      {id === "proposals" && openQuote ? " ·" : ""}
                    </button>
                  ))}
                </nav>
                <div className={s.channelContent} ref={log}>
                  {tab === "conversation" ? (
                    <div className={s.chatLog}>
                      <div className={s.chatDate}>
                        Project conversation &middot; <ClientText>{() => project.createdAt.toLocaleDateString("en", { month: "short", day: "numeric" })}</ClientText>
                      </div>
                      {project.messages.map((m) => (
                        <MessageRow key={m.id} m={m} project={project} track={track} onPreview={() => setModal("preview")} />
                      ))}
                    </div>
                  ) : tab === "brief" ? (
                    <div className={s.tabPanel}>
                      <h3>Project brief</h3>
                      <p>The information submitted at the start of this project.</p>
                      <Info label="Project name" value={project.name} />
                      <Info label={words.typeLabel} value={project.siteType ? SITE_TYPE_NAMES_EN[project.siteType] : "-"} />
                      <Info label={words.ideaLabel} value={project.brief} />
                      {project.requirements ? <Info label="Requirements" value={project.requirements} /> : null}
                      <Info label={words.domainLabel} value={project.domain || "To be decided"} />
                      <Info label="Contact" value={`${project.contactName} · ${project.contactEmail}${project.accountEmail && project.accountEmail !== project.contactEmail ? ` (account ${project.accountEmail})` : ""}`} />
                      <button type="button" className={cx(s.btn, s.outline)} onClick={() => setModal("brief")} disabled={closed}>
                        <Ico name="edit" className={s.ico} /> Edit brief
                      </button>
                    </div>
                  ) : tab === "files" ? (
                    <div className={s.tabPanel}>
                      <div className={s.spread}>
                        <h3>Project files</h3>
                        <button type="button" className={s.btn} onClick={() => fileInput.current?.click()} disabled={uploading}>
                          <Ico name="paperclip" className={s.ico} /> Attach
                        </button>
                      </div>
                      <p>Logos, photos, documents and website deliverables.</p>
                      {project.files.length ? project.files.map((f) => <FileCard key={f.id} file={f} />) : <div className={s.empty}>No files yet. Add your first project asset.</div>}
                    </div>
                  ) : tab === "proposals" ? (
                    <div className={s.tabPanel}>
                      <div className={s.spread}>
                        <h3>Proposals &amp; payments</h3>
                        <button type="button" className={s.btn} onClick={() => setModal("proposal")} disabled={!unpaid}>
                          <Ico name="plus" className={s.ico} /> Proposal
                        </button>
                      </div>
                      <p>Review your custom scope, approve and pay using credits.</p>
                      {project.messages.filter((m) => m.kind === "quote").length ? (
                        project.messages
                          .filter((m) => m.kind === "quote")
                          .map((m) => (
                            <div key={m.id}>
                              <MessageCard m={m} project={project} track={track} onPreview={() => setModal("preview")} />
                            </div>
                          ))
                      ) : (
                        <div className={s.empty}>No proposals yet. Your project team will send one here.</div>
                      )}
                    </div>
                  ) : (
                    <div className={s.tabPanel}>
                      <div className={s.spread}>
                        <h3>Project milestones</h3>
                        <button type="button" className={s.btn} onClick={() => setModal("stage")} disabled={closed}>
                          Update stage
                        </button>
                      </div>
                      <p>{words.milestonesHelp}</p>
                      {stageNames.map((name, i) => {
                        const done = i < project.stage || project.stage === FINAL_STAGE;
                        const current = !done && i === project.stage;
                        return (
                          <div key={name} className={s.infoCard}>
                            <div className={cx(s.milestone, done && s.done, current && s.current)}>
                              <span className={s.msDot}>{done ? <Ico name="check" className={s.ico} /> : i + 1}</span>
                              <b>{name}</b>
                              <span style={{ marginLeft: "auto" }}>{done ? "Complete" : current ? "Current" : "Upcoming"}</span>
                            </div>
                          </div>
                        );
                      })}
                      {project.messages
                        .filter((m) => m.kind === "progress" && m.title !== "brief")
                        .map((m) => (
                          <MessageCard key={m.id} m={m} project={project} track={track} onPreview={() => setModal("preview")} />
                        ))}
                    </div>
                  )}
                </div>
                {tab === "conversation" ? (
                  <form className={s.composer} onSubmit={send}>
                    <div className={s.composeBox}>
                      <textarea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={onComposerKey}
                        aria-label="Message"
                        maxLength={4000}
                        placeholder={internal ? "Write an internal note (visible to admin only)..." : `Message ${project.name}...`}
                      />
                      <div className={s.composeTools}>
                        <div className={s.row}>
                          <button type="button" className={s.iconbtn} title="Attach photos or documents" onClick={() => fileInput.current?.click()} disabled={uploading}>
                            <Ico name="paperclip" className={s.ico} />
                          </button>
                          <button type="button" className={s.iconbtn} title="Send payment proposal" onClick={() => setModal("proposal")} disabled={!unpaid}>
                            <Ico name="coins" className={s.ico} />
                          </button>
                          <button type="button" className={s.iconbtn} title="Share project update" onClick={() => setModal("progress")} disabled={closed}>
                            <Ico name="chart" className={s.ico} />
                          </button>
                          <button type="button" className={s.iconbtn} title="Request approval" onClick={() => setModal("approval")} disabled={closed}>
                            <Ico name="checkcircle" className={s.ico} />
                          </button>
                          <button type="button" className={cx(s.noteToggle, internal && s.active)} aria-pressed={internal} onClick={() => setInternal((on) => !on)}>
                            <Ico name="note" className={s.ico} /> Note
                          </button>
                        </div>
                        <button className={s.btn} type="submit" disabled={sending || !draft.trim()}>
                          Send <Ico name="send" className={s.ico} />
                        </button>
                      </div>
                    </div>
                    <div className={s.composerFoot}>
                      <span>{internal ? "Only visible to the admin team." : "Private project conversation"}</span>
                      <span>Enter to send &middot; Shift + Enter for a new line</span>
                    </div>
                  </form>
                ) : null}
              </>
            ) : (
              <div className={s.tabPanel}>
                <div className={s.empty}>No website requests yet. New requests from the website creation and improvement pages appear here.</div>
              </div>
            )}
          </section>

          {project ? (
            <aside className={s.projectRail} aria-label="Project details">
              <div className={s.railSection}>
                <h4>
                  Project details{" "}
                  <button type="button" className={cx(s.iconbtn, s.mobileRail)} aria-label="Close details" onClick={() => setShowRail(false)}>
                    <Ico name="close" className={s.ico} />
                  </button>
                </h4>
                <span className={cx(s.pill, project.stage === FINAL_STAGE ? s.green : project.status === "declined" ? null : s.orange)}>{statusName(project)}</span>
                <div className={s.projectName}>{project.name}</div>
                <p>{project.finalUrl ? <a href={project.finalUrl} target="_blank" rel="noopener noreferrer nofollow">{project.domain}</a> : project.domain || words.noDomain}</p>
              </div>
              <div className={s.railSection}>
                <h4>
                  Project journey <span className={s.muted}>{Math.round(((project.stage + 1) / stageNames.length) * 100)}%</span>
                </h4>
                <div className={s.railProgress}>
                  <i style={{ width: `${Math.round(((project.stage + 1) / stageNames.length) * 100)}%` }} />
                </div>
                {stageNames.map((name, i) => {
                  const done = i < project.stage || project.stage === FINAL_STAGE;
                  return (
                    <div key={name} className={cx(s.milestone, done && s.done, !done && i === project.stage && s.current)}>
                      <span className={s.msDot}>{done ? <Ico name="check" className={s.ico} /> : i + 1}</span>
                      {name}
                    </div>
                  );
                })}
              </div>
              {track === "creation" ? (
                <div className={s.railSection}>
                  <h4>First visual direction</h4>
                  <div className={s.miniPreview} dangerouslySetInnerHTML={{ __html: artworkSvg(project.siteType, `rail${project.id}`) }} />
                  <button type="button" className={s.railAction} onClick={() => setModal("preview")}>
                    <Ico name="monitor" className={s.ico} /> Open first concept <Ico name="chevron" className={s.ico} />
                  </button>
                </div>
              ) : (
                <div className={s.railSection}>
                  <h4>Review checklist</h4>
                  <p>{IMPROVEMENT_FOCUS_DATA.find((f) => f.id === project.siteType)?.goal ?? "Find the right priorities"}</p>
                  <button type="button" className={s.railAction} onClick={() => setModal("preview")}>
                    <Ico name="search" className={s.ico} /> Open review plan <Ico name="chevron" className={s.ico} />
                  </button>
                </div>
              )}
              <div className={s.railSection}>
                <h4>Client &amp; team</h4>
                <div className={s.row}>
                  <span className={cx(s.avatar, s.team)}>R</span>
                  <div style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 12 }}>{project.assignee || "RepGet Studio"}</b>
                    <p>{words.studio}</p>
                  </div>
                </div>
                <div className={s.railData} style={{ marginTop: 12 }}>
                  <div>
                    <span>Email</span>
                    <b>{project.contactEmail}</b>
                  </div>
                  <div>
                    <span>Credits</span>
                    <b>{credits(project.availableCredits)}</b>
                  </div>
                  <div>
                    <span>Workspace</span>
                    <b>{project.organizationName}</b>
                  </div>
                </div>
                <button type="button" className={s.railAction} onClick={() => setModal("assign")}>
                  <Ico name="users" className={s.ico} /> Assign team member <Ico name="chevron" className={s.ico} />
                </button>
              </div>
              <div className={s.railSection}>
                <h4>Project actions</h4>
                {(
                  [
                    ["proposal", "coins", project.status === "quoted" ? "Replace proposal" : "Create proposal", !unpaid],
                    ["progress", "chart", "Share progress", closed],
                    ["approval", "checkcircle", "Request approval", closed],
                    ["stage", "flag", "Update milestone", closed],
                    ["handover", "rocket", words.handover, project.status !== "paid"],
                  ] as const
                ).map(([action, icon, label, disabled]) => (
                  <button
                    key={action}
                    type="button"
                    className={s.railAction}
                    onClick={() => setModal(action)}
                    disabled={disabled}
                    title={disabled ? (action === "proposal" ? "Paid: extra work is a new request." : action === "handover" ? "Once the proposal is paid." : "This project is closed.") : undefined}
                  >
                    <Ico name={icon} className={s.ico} /> {label} <Ico name="chevron" className={s.ico} />
                  </button>
                ))}
                {unpaid ? (
                  <button type="button" className={s.railAction} onClick={() => setModal("decline")}>
                    <Ico name="close" className={s.ico} /> Decline request <Ico name="chevron" className={s.ico} />
                  </button>
                ) : null}
              </div>
            </aside>
          ) : null}
        </div>
      </main>

      <input ref={fileInput} type="file" multiple hidden accept={PROJECT_FILE_ACCEPT} onChange={(event) => void attach(event.target.files)} />

      {modal ? (
        <Modals
          kind={modal}
          close={() => setModal(null)}
          project={project}
          track={track}
          inbox={inbox}
          hrefFor={hrefFor}
          onDone={(message) => {
            setModal(null);
            setTab("conversation");
            toast.success(message);
            router.refresh();
          }}
          openBrief={() => setModal("brief")}
        />
      ) : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className={s.infoCard}>
      <b>{label}</b>
      <p>{value}</p>
    </div>
  );
}

function FileCard({ file }: { file: ProjectFileView }) {
  return (
    <div className={s.messageCard}>
      <div className={s.fileRow}>
        <Ico name="file" className={s.ico} />
        <div>
          <b>{file.name}</b>
          <small>
            {(file.size / 1024).toFixed(1)} KB &middot; {file.contentType || "File"}
            {file.internal ? " · Internal" : ""}
          </small>
        </div>
        {file.href ? (
          <a className={cx(s.btn, s.outline)} href={file.href} aria-label={`Download ${file.name}`} rel="noopener">
            <Ico name="download" className={s.ico} />
          </a>
        ) : (
          <small>Deleted after the retention period</small>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed picture: next/image cannot fetch it */}
      {file.previewHref ? <img alt={file.name} src={file.previewHref} loading="lazy" /> : null}
    </div>
  );
}

function MessageRow({ m, project, track, onPreview }: { m: ProjectMessageView; project: AdminProjectDetail; track: ProjectTrack; onPreview: () => void }) {
  const team = m.author !== "client";
  const name = m.author === "system" ? "RepGet" : m.authorName;
  return (
    <article className={cx(s.message, m.internal && s.noteMessage)}>
      <span className={cx(s.avatar, team ? s.team : s.client)}>{team ? "R" : initials(project.name)}</span>
      <div className={s.messageBody}>
        <div className={s.messageHeader}>
          <b>{name}</b>
          <small>
            <ClientText>{() => m.createdAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</ClientText>
          </small>
          {m.internal ? <span className={cx(s.pill, s.orange)}>Internal note</span> : null}
        </div>
        {m.body && m.kind !== "progress" ? <div className={s.messageText}>{m.body}</div> : null}
        <MessageCard m={m} project={project} track={track} onPreview={onPreview} />
      </div>
    </article>
  );
}

function MessageCard({ m, project, track, onPreview }: { m: ProjectMessageView; project: AdminProjectDetail; track: ProjectTrack; onPreview: () => void }) {
  const words = TRACK_WORDS[track];
  const stageNames = STAGE_NAMES_EN[track];
  if (m.kind === "file") return m.file ? <FileCard file={m.file} /> : <div className={s.messageCard}><p>File no longer available.</p></div>;
  if (m.kind === "concept") {
    return (
      <div className={s.messageCard}>
        <div className={s.cardtop}>
          <Ico name="layout" className={s.ico} /> {track === "creation" ? "Website concept" : "Improvement review plan"}
        </div>
        <h4>
          {project.name} &middot; {track === "creation" ? "First visual direction" : "Review checklist"}
        </h4>
        <p>A premium starting direction prepared from your brief. Our team can now refine the structure, style and functionality with you.</p>
        <div className={s.cardActions}>
          <button type="button" className={s.btn} onClick={onPreview}>
            Open concept <Ico name="up" className={s.ico} />
          </button>
        </div>
      </div>
    );
  }
  if (m.kind === "quote") {
    const label = m.status === "paid" ? "Paid" : m.status === "replaced" ? "Replaced" : "Awaiting payment";
    return (
      <div className={s.messageCard}>
        <div className={s.cardtop}>
          <Ico name="coins" className={s.ico} /> Proposal <span className={cx(s.pill, m.status === "paid" ? s.green : m.status === "open" ? s.orange : null)}>{label}</span>
        </div>
        <h4>{m.title || "Proposal"}</h4>
        <p>{m.details}</p>
        <div className={s.price}>
          {credits(m.credits ?? 0)} <small>credits</small>
        </div>
        <p>
          {m.status === "paid"
            ? "Paid from the client's credits."
            : m.status === "replaced"
              ? "Replaced by a newer proposal. Only the latest can be paid."
              : "One-time project payment. Review and accept before work begins."}
        </p>
      </div>
    );
  }
  if (m.kind === "approval") {
    return (
      <div className={s.messageCard}>
        <div className={s.cardtop}>
          <Ico name="checkcircle" className={s.ico} /> Review requested{" "}
          <span className={cx(s.pill, m.status === "approved" ? s.green : s.orange)}>{m.status === "approved" ? "Approved" : m.status === "revision" ? "Changes requested" : "Pending"}</span>
        </div>
        <h4>{m.title}</h4>
        <p>{m.details || words.approvalDefault}</p>
        <div className={s.cardActions}>
          <button type="button" className={cx(s.btn, s.outline)} onClick={onPreview}>
            {words.viewConcept} <Ico name="up" className={s.ico} />
          </button>
        </div>
      </div>
    );
  }
  if (m.kind === "progress") {
    if (m.title === "brief") return <div className={s.messageText}>Project brief updated.</div>;
    return (
      <div className={s.messageCard}>
        <div className={s.cardtop}>
          <Ico name="chart" className={s.ico} /> Project update
        </div>
        <h4>{stageNames[m.stage ?? project.stage]}</h4>
        <p>{m.author === "system" && m.credits ? `Payment received: ${credits(m.credits)} credits.` : m.details || "Progress updated."}</p>
      </div>
    );
  }
  if (m.kind === "handover") {
    return (
      <div className={s.messageCard}>
        <div className={s.cardtop}>
          <Ico name="rocket" className={s.ico} /> {track === "creation" ? "Website handover" : "Project completed"}
        </div>
        <h4>{stageNames[FINAL_STAGE]}</h4>
        {m.title ? (
          <p>
            <a href={m.title} target="_blank" rel="noopener noreferrer nofollow">
              {m.title}
            </a>
          </p>
        ) : null}
        <p>{m.details}</p>
      </div>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ modals */

function Modal({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: ReactNode }) {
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
    <div className={s.modalback} onClick={(event) => event.target === event.currentTarget && close()}>
      <div ref={box} className={s.modal} role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 900 } : undefined}>
        <div className={s.spread}>
          <h2>{title}</h2>
          <button type="button" className={s.iconbtn} data-close aria-label="Close" onClick={close}>
            <Ico name="close" className={s.ico} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, name, ...input }: { label: string; name: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={s.field}>
      <label htmlFor={`mf-${name}`}>{label}</label>
      <input id={`mf-${name}`} name={name} {...input} />
    </div>
  );
}

function Area({ label, name, ...input }: { label: string; name: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className={s.field}>
      <label htmlFor={`mf-${name}`}>{label}</label>
      <textarea id={`mf-${name}`} name={name} {...input} />
    </div>
  );
}

function FormModal({
  title,
  intro,
  submit,
  close,
  run,
  children,
}: {
  title: string;
  intro?: string;
  submit: string;
  close: () => void;
  run: (data: FormData) => Promise<{ ok: true } | { ok: false; error: string }>;
  children: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          start(async () => {
            const result = await run(data);
            if (!result.ok) setError(result.error);
          });
        }}
      >
        {intro ? <p>{intro}</p> : null}
        {children}
        {error ? (
          <p className={s.modalError} role="alert">
            {error}
          </p>
        ) : null}
        <div className={s.modalActions}>
          <button type="button" className={cx(s.btn, s.outline)} onClick={close}>
            Cancel
          </button>
          <button className={s.btn} type="submit" disabled={pending}>
            {submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Modals({
  kind,
  close,
  project,
  track,
  inbox,
  hrefFor,
  onDone,
  openBrief,
}: {
  kind: ModalKind;
  close: () => void;
  project: AdminProjectDetail | null;
  track: ProjectTrack;
  inbox: InboxProject[];
  hrefFor: (id: string) => string;
  onDone: (message: string) => void;
  openBrief: () => void;
}) {
  const words = TRACK_WORDS[track];
  const stageNames = STAGE_NAMES_EN[track];
  const str = (data: FormData, key: string) => String(data.get(key) ?? "");
  const after = (message: string) => (result: { ok: true } | { ok: false; error: string }) => {
    if (result.ok) onDone(message);
    return result;
  };

  if (kind === "notifications") {
    const unread = inbox.filter((p) => p.unread > 0);
    return (
      <Modal title="Project notifications" close={close}>
        <p>{unread.length ? "Projects with messages from the client you have not opened yet." : "Nothing new from clients. New messages, files and review answers appear here and in the inbox."}</p>
        {unread.length ? (
          <ul className={s.checklist}>
            {unread.map((p) => (
              <li key={p.id}>
                <Ico name="messages" className={s.ico} />
                <Link href={hrefFor(p.id)} onClick={close}>
                  {p.name} &middot; {p.unread} new
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <div className={s.modalActions}>
          <button type="button" className={s.btn} onClick={close}>
            Close
          </button>
        </div>
      </Modal>
    );
  }
  if (kind === "settings") {
    return (
      <Modal title="Project settings" close={close}>
        <p>Manage the selected website project&apos;s details.</p>
        <div className={s.modalActions}>
          <button type="button" className={cx(s.btn, s.outline)} onClick={close}>
            Close
          </button>
          <button type="button" className={s.btn} onClick={openBrief} disabled={!project}>
            Edit project brief
          </button>
        </div>
      </Modal>
    );
  }
  if (!project) return null;

  if (kind === "preview") {
    if (track === "creation") {
      const type = CREATION_TYPE_DATA.find((t) => t.id === project.siteType) ?? CREATION_TYPE_DATA[0];
      return (
        <Modal title="Website concept" close={close} wide>
          <p>
            Starting concept for {project.name}: the fixed {type.title.toLowerCase()} direction
            {project.conceptTemplate ? ` (template "${project.conceptTemplate}")` : ""}. A draft, not a live website.
          </p>
          <div className={s.miniPreview} dangerouslySetInnerHTML={{ __html: artworkSvg(project.siteType, `modal${project.id}`) }} />
          <div className={s.modalActions}>
            <button type="button" className={s.btn} onClick={close}>
              Close
            </button>
          </div>
        </Modal>
      );
    }
    const focus = IMPROVEMENT_FOCUS_DATA.find((f) => f.id === project.siteType) ?? IMPROVEMENT_FOCUS_DATA[IMPROVEMENT_FOCUS_DATA.length - 1];
    return (
      <Modal title="Improvement review plan" close={close}>
        <p>Review checklist for {project.name}. Based on the client request. No live audit has been performed.</p>
        <ul className={s.checklist}>
          {focus.tasks.map((task) => (
            <li key={task}>
              <Ico name="checkcircle" className={s.ico} /> {task}
            </li>
          ))}
        </ul>
        <div className={s.modalActions}>
          <button type="button" className={s.btn} onClick={close}>
            Close
          </button>
        </div>
      </Modal>
    );
  }
  if (kind === "proposal") {
    const replacing = project.status === "quoted";
    return (
      <FormModal
        title={replacing ? "Replace the payment proposal" : "Create a payment proposal"}
        intro={
          replacing
            ? "The new proposal replaces the current one in the project conversation; the client can only pay the latest."
            : "Send a custom scope and credit amount into the project conversation."
        }
        submit="Send proposal"
        close={close}
        run={async (data) =>
          after("Proposal sent to the client.")(
            await adminSetQuote(project.id, { title: str(data, "title"), scope: str(data, "scope"), credits: Number(str(data, "amount")) }),
          )
        }
      >
        <Field label="Proposal title" name="title" placeholder="Website development" defaultValue={replacing ? (project.quoteTitle ?? "") : ""} required maxLength={160} />
        <Area label="Scope and deliverables" name="scope" placeholder="Pages, functionality, timelines, revisions..." defaultValue={replacing ? (project.scope ?? "") : ""} required maxLength={4000} />
        <Field
          label="Required credits"
          name="amount"
          type="number"
          min={1}
          max={1000000}
          step={1}
          placeholder="2400"
          defaultValue={replacing && project.creditCost ? String(project.creditCost) : ""}
          required
        />
      </FormModal>
    );
  }
  if (kind === "progress" || kind === "stage") {
    const paid = project.status === "paid";
    return (
      <FormModal
        title={kind === "progress" ? "Share a progress update" : "Update project milestone"}
        submit={kind === "progress" ? "Share update" : "Save milestone"}
        close={close}
        run={async (data) => after("Project progress shared.")(await adminUpdateStage(project.id, { stage: Number(str(data, "stage")), details: str(data, "scope") }))}
      >
        <div className={s.field}>
          <label htmlFor="mf-stage">Current stage</label>
          <select id="mf-stage" name="stage" defaultValue={String(project.stage)}>
            {stageNames.map((name, i) => (
              <option key={name} value={i} disabled={i === FINAL_STAGE || (i > PROPOSAL_STAGE && !paid)}>
                {name}
                {i === FINAL_STAGE ? ` (${words.handover})` : i > PROPOSAL_STAGE && !paid ? " (after payment)" : ""}
              </option>
            ))}
          </select>
        </div>
        <Area label="Update for the client" name="scope" placeholder="What has been completed? What happens next?" maxLength={4000} />
      </FormModal>
    );
  }
  if (kind === "approval") {
    return (
      <FormModal
        title={words.approvalTitle}
        submit="Send approval request"
        close={close}
        run={async (data) => after("Approval requested.")(await adminRequestApproval(project.id, { title: str(data, "title"), details: str(data, "scope") }))}
      >
        <Field label="Review title" name="title" placeholder={words.approvalPlaceholder} required maxLength={160} />
        <Area label="What should the client review?" name="scope" placeholder="Share the design direction or specific feedback needed." maxLength={4000} />
      </FormModal>
    );
  }
  if (kind === "handover") {
    return (
      <FormModal
        title={words.handoverTitle}
        intro={words.handoverHelp}
        submit={words.handoverButton}
        close={close}
        run={async (data) => after(words.handoverToast)(await adminCompleteHandover(project.id, { finalUrl: str(data, "domain"), notes: str(data, "scope") }))}
      >
        <Field label="Final website address" name="domain" placeholder="example.com" defaultValue={project.finalUrl ?? project.domain ?? ""} />
        <Area label="Handover notes" name="scope" placeholder="Hosting, access instructions and next steps..." required maxLength={4000} />
      </FormModal>
    );
  }
  if (kind === "assign") {
    return (
      <FormModal title="Assign a project lead" submit="Assign" close={close} run={async (data) => after("Project lead assigned.")(await adminAssign(project.id, str(data, "owner")))}>
        <Field label="Team member" name="owner" placeholder="RepGet Studio" defaultValue={project.assignee ?? ""} maxLength={80} />
      </FormModal>
    );
  }
  if (kind === "brief") {
    return (
      <FormModal
        title="Edit project brief"
        submit="Save brief"
        close={close}
        run={async (data) =>
          after("Project brief saved.")(await adminUpdateBrief(project.id, { name: str(data, "name"), brief: str(data, "brief"), domain: str(data, "domain") }))
        }
      >
        <Field label="Project name" name="name" defaultValue={project.name} required maxLength={120} />
        <Area label={words.ideaField} name="brief" defaultValue={project.brief} required maxLength={4000} />
        <Field label={words.domainField} name="domain" placeholder="example.com" defaultValue={project.domain ?? ""} />
      </FormModal>
    );
  }
  if (kind === "decline") {
    return (
      <FormModal
        title="Decline this request"
        intro="The client is told why, in the conversation and by email. Nothing is charged."
        submit="Decline request"
        close={close}
        run={async (data) => after("Request declined.")(await adminDecline(project.id, str(data, "reason")))}
      >
        <Area label="Reason" name="reason" placeholder="Why we cannot take this project on as requested..." required maxLength={1000} />
      </FormModal>
    );
  }
  return null;
}
