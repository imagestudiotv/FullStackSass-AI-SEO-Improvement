"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { channelName, counted } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import { METRICS, sourceKeeps } from "@/lib/impact/calc";
import { COUNT_MAX, IMPACT_BRIEF_KINDS, offeredChannels, TEXT_MAX, type ImpactBriefKind, type ImpactChannel } from "@/lib/impact/config";
import { addLinksAction, createProjectAction, decidePostsAction, deleteProjectAction, recordBriefAction, removeRowAction, saveBriefAction, saveCommitmentsAction, saveProjectAction, saveResultsAction, saveRowAction } from "@/lib/impact/manage-actions";
import type { ManageProject, ManageRow } from "@/lib/impact/manage-types";

import { ChannelIcon, connectedSaid, copyText, Field, hrefOf, Modal, NO_FILTERS, refOf, refusal, RelationshipFields, text, ticked, useChange, useDesk, type OpenDialog, type Words } from "./shared";
import type { Tab } from "./tabs";
import { uploadPicture } from "./upload";

/** The dashboard's dialogs (design newTopic, add, edit, setPlan, setResults, invite, brief, recordLink, discover). */

type Closing = { onClose: () => void };

/** "New campaign", and the same fields later as "Project settings". `leave`: the list to go back to once it is deleted. */
export function ProjectDialog({ words, project, leave = "/dashboard/impact", onClose }: { words: Words; project?: ManageProject; leave?: string } & Closing) {
  const { own } = words;
  const say = own.dialog;
  const router = useRouter();
  const { busy, error, setError, send } = useChange(words);
  const [cover, setCover] = useState(project?.coverUrl ?? null);
  const [uploading, setUploading] = useState(false);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploading(true);
    const result = await uploadPicture(file, "cover", project?.id);
    setUploading(false);
    if ("url" in result) setCover(result.url);
    else setError(refusal(words, result));
  };
  const save = (form: FormData) => {
    const fields = {
      name: text(form, "name"),
      subtitle: text(form, "subtitle"),
      preparedBy: text(form, "preparedBy"),
      networkTopic: text(form, "topic"),
      periodStart: text(form, "from") || null,
      periodEnd: text(form, "to") || null,
      coverUrl: project && cover === project.coverUrl ? undefined : cover,
    };
    if (project) send(() => saveProjectAction(project.id, { ...fields, slug: text(form, "slug") }), onClose);
    else send(() => createProjectAction(fields), ({ id }) => router.push(`/dashboard/impact/${id}`));
  };
  const remove = () => {
    if (project && window.confirm(say.deleteSure)) send(() => deleteProjectAction(project.id), () => router.push(leave));
  };
  return (
    <Modal
      title={project ? own.bar.settings : say.newTitle}
      own={own}
      onClose={onClose}
      onSubmit={save}
      submit={project ? say.save : say.create}
      busy={busy || uploading}
      error={error}
      extra={
        project ? (
          <button type="button" className="plain bad" onClick={remove} disabled={busy}>
            {say.delete}
          </button>
        ) : null
      }
    >
      <Field label={say.name} name="name" value={project?.name} placeholder={say.nameHint} maxLength={TEXT_MAX.name} required />
      <Field label={say.subtitle} name="subtitle" value={project?.subtitle} maxLength={TEXT_MAX.subtitle} />
      <Field label={say.preparedBy} name="preparedBy" value={project?.preparedBy} maxLength={TEXT_MAX.preparedBy} required />
      <Field label={say.hashtag} name="topic" value={project?.topic ? `#${project.topic}` : ""} placeholder="#myproject" maxLength={31} />
      <p className="note">{say.hashtagNote}</p>
      <div className="fields">
        <Field label={say.from} name="from" type="date" value={project?.periodStart} />
        <Field label={say.to} name="to" type="date" value={project?.periodEnd} />
      </div>
      {project ? (
        <>
          <Field label={say.address} name="slug" value={project.slug} maxLength={80} autoCapitalize="none" spellCheck={false} required />
          <p className="note">{say.addressNote}</p>
        </>
      ) : null}
      <label>
        {say.cover}
        <span className="buttons picker">
          <span className="button">{uploading ? own.desk.uploading : say.chooseCover}</span>
          {cover ? (
            <button
              type="button"
              className="plain"
              onClick={(event) => {
                event.preventDefault();
                setCover(null);
              }}
            >
              {say.removeCover}
            </button>
          ) : null}
        </span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void choose(event.target.files?.[0])} />
      </label>
      {/* eslint-disable-next-line @next/next/no-img-element -- a preview of the owner's own upload */}
      {cover ? <img className="bigpic" src={cover} alt="" /> : null}
    </Modal>
  );
}

/** Where a new publication is seen after it was added. */
const TAB_OF: Partial<Record<string, Tab>> = { mention: "mentions", contributor: "contributors", repost: "amplification" };

function AddDialog({ channel, relationship = "owned", onClose }: Extract<OpenDialog, { kind: "add" }> & Closing) {
  const desk = useDesk();
  const { copy, own, project, rows } = desk;
  const say = own.dialog;
  const { busy, error, send } = useChange(desk);
  const titles: Partial<Record<string, string>> = { mention: channel === "article" ? own.mentions.add : say.addMention, repost: say.addRepost, contributor: say.addContributor };
  const save = (form: FormData) => {
    const kind = text(form, "relationship");
    send(
      () => addLinksAction(project.id, { publisher: text(form, "publisher"), handle: text(form, "handle"), channel: text(form, "channel") || null, relationship: kind, original: text(form, "original") || null, urls: text(form, "urls") }),
      ({ ids, skipped, secret, youtube, connected }) => {
        const notices = [counted(desk, own.notice.added, ids.length)];
        if (skipped) notices.push(counted(desk, own.notice.skipped, skipped));
        if (secret) notices.push(own.notice.secret);
        if (youtube === "refused") notices.push(own.youtube.refused);
        notices.push(...connectedSaid(desk, connected));
        desk.go(TAB_OF[kind] ?? "publications", { filters: NO_FILTERS });
        desk.say(notices.join(" "));
        onClose();
      },
    );
  };
  return (
    <Modal title={titles[relationship] ?? say.addTitle} own={own} onClose={onClose} onSubmit={save} submit={own.bar.add} busy={busy} error={error}>
      <p className="note">{say.addText}</p>
      <Field label={say.brand} name="publisher" value={relationship === "owned" ? desk.filters.publisher || project.preparedBy : ""} list="impact-publishers" maxLength={TEXT_MAX.publisher} required />
      <datalist id="impact-publishers">
        {[...new Set(rows.map((row) => row.publisher))].map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Field label={say.handle} name="handle" placeholder={say.handleHint} maxLength={TEXT_MAX.handle} />
      <label>
        {say.channel}
        <select name="channel" defaultValue={channel ?? ""}>
          <option value="">{say.detect}</option>
          {offeredChannels([channel]).map((key) => (
            <option key={key} value={key}>
              {channelName(copy, key)}
            </option>
          ))}
        </select>
      </label>
      <RelationshipFields relationship={relationship} />
      <label>
        {say.urls}
        <textarea name="urls" rows={4} placeholder="https://..." required />
      </label>
      <p className="note">{say.urlsNote}</p>
    </Modal>
  );
}

/** "Record totals": today's numbers of one publication, its words and its relationship. */
function TotalsDialog({ row, onClose }: { row: ManageRow } & Closing) {
  const desk = useDesk();
  const { copy, own, project } = desk;
  const say = own.dialog;
  const { busy, error, send } = useChange(desk);
  const live = row.networkPostId !== null;
  const article = row.channel === "article";
  const remove = () => {
    if (!window.confirm(live ? say.hideSure : say.removeSure)) return;
    send(
      () => removeRowAction(project.id, refOf(row)),
      () => {
        desk.say(own.notice.removed);
        onClose();
      },
    );
  };
  const save = (form: FormData) =>
    send(
      () =>
        saveRowAction(project.id, refOf(row), {
          url: row.url,
          channel: text(form, "channel") || row.channel,
          publisher: text(form, "publisher"),
          handle: text(form, "handle"),
          title: text(form, "title"),
          relationship: text(form, "relationship"),
          original: text(form, "original") || null,
          counts: METRICS.map((metric) => text(form, metric)),
          recordedOn: project.today,
          evidence: row.evidence,
          shareEvidence: row.shareEvidence,
          inReport: ticked(form, "inReport"),
          ...(article ? { summary: text(form, "summary"), language: text(form, "language"), credit: ticked(form, "credit") } : {}),
        }),
      ({ review }) => {
        desk.say(review ? own.notice.review : own.notice.saved);
        onClose();
      },
    );
  return (
    <Modal
      title={say.totals}
      own={own}
      onClose={onClose}
      onSubmit={save}
      submit={say.save}
      busy={busy}
      error={error}
      extra={
        <button type="button" className="plain bad" onClick={remove} disabled={busy}>
          {say.removeLink}
        </button>
      }
    >
      {row.url ? (
        <p className="note">
          <a href={hrefOf(row, desk.locale) ?? undefined} target="_blank" rel="nofollow noopener noreferrer">
            {live ? row.title : row.url} ↗
          </a>
        </p>
      ) : null}
      {live ? (
        <p className="note">{own.desk.networkRow}</p>
      ) : (
        <>
          <label>
            {say.channel}
            <select name="channel" defaultValue={row.channel}>
              {offeredChannels([row.channel]).filter((key) => key !== "network" || row.channel === "network").map((key) => (
                <option key={key} value={key}>
                  {channelName(copy, key)}
                </option>
              ))}
            </select>
          </label>
          <Field label={own.desk.postTitle} name="title" value={row.title} maxLength={TEXT_MAX.title} required />
          <Field label={say.brand} name="publisher" value={row.publisher} maxLength={TEXT_MAX.publisher} required />
          <Field label={say.handle} name="handle" value={row.handle} maxLength={TEXT_MAX.handle} />
        </>
      )}
      <RelationshipFields row={row} article={article} />
      {article ? (
        <>
          <label>
            {say.summary}
            <textarea name="summary" rows={3} defaultValue={row.summary ?? ""} maxLength={TEXT_MAX.summary} />
          </label>
          <Field label={say.language} name="language" value={row.language} maxLength={12} />
          <label className="check">
            <input type="checkbox" name="credit" defaultChecked={row.credit} /> {say.credit}
          </label>
        </>
      ) : null}
      {live ? null : (
        <>
          <p className="note">{row.source === "youtube" ? own.desk.youtubeRow : row.source === "connected" ? format(own.desk.connectedRow, { platform: channelName(copy, row.channel) }) : say.totalsNote}</p>
          <CountFields row={row} article={article} className="fields" />
        </>
      )}
      <label className="check">
        <input type="checkbox" name="inReport" defaultChecked={row.inReport} /> {own.desk.inReport}
      </label>
    </Modal>
  );
}

/** The five numbers. Empty is "not known". What YouTube or a connected account read cannot be typed over (sourceKeeps). */
export function CountFields({ row, article, className }: { row?: ManageRow; article: boolean; className: string }) {
  const { copy, own } = useDesk();
  return (
    <div className={className}>
      {METRICS.map((metric, index) => (
        <Field
          key={metric}
          label={index === 0 && article ? own.desk.pageViews : copy.metrics[metric]}
          name={metric}
          type="number"
          inputMode="numeric"
          min={0}
          max={COUNT_MAX}
          step={1}
          placeholder={copy.na}
          value={row?.counts[index]}
          readOnly={sourceKeeps(row?.source, row?.channel, index) && row?.counts[index] !== null}
        />
      ))}
    </div>
  );
}

function CommitmentsDialog({ onClose }: Closing) {
  const desk = useDesk();
  const { copy, own, project } = desk;
  const { busy, error, send } = useChange(desk);
  const channels = offeredChannels(project.commitments.map((row) => row.channel));
  const save = (form: FormData) => send(() => saveCommitmentsAction(project.id, Object.fromEntries(channels.map((channel) => [channel, text(form, channel)])) as Partial<Record<ImpactChannel, string>>), onClose);
  return (
    <Modal title={own.dialog.commitments} own={own} onClose={onClose} onSubmit={save} submit={own.dialog.save} busy={busy} error={error}>
      <p className="note">{own.dialog.commitmentsNote}</p>
      <div className="fields">
        {channels.map((channel) => (
          <Field
            key={channel}
            label={channel === "article" ? own.delivery.ownArticles : channelName(copy, channel)}
            name={channel}
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            step={1}
            value={project.commitments.find((item) => item.channel === channel)?.agreed}
          />
        ))}
      </div>
    </Modal>
  );
}

const RESULTS = ["visits", "inquiries", "bookings"] as const;

function ResultsDialog({ onClose }: Closing) {
  const desk = useDesk();
  const { own, project } = desk;
  const { busy, error, send } = useChange(desk);
  const save = (form: FormData) => send(() => saveResultsAction(project.id, { visits: text(form, "visits"), inquiries: text(form, "inquiries"), bookings: text(form, "bookings"), note: text(form, "note") }), onClose);
  return (
    <Modal title={own.delivery.results} own={own} onClose={onClose} onSubmit={save} submit={own.dialog.save} busy={busy} error={error}>
      <p className="note">{own.dialog.resultsNote}</p>
      {RESULTS.map((name) => (
        <Field key={name} label={own.delivery[name]} name={name} type="number" inputMode="numeric" min={0} max={COUNT_MAX} step={1} value={project.results[name]} />
      ))}
      <label>
        {own.dialog.attribution}
        <textarea name="note" rows={3} defaultValue={project.results.note ?? ""} maxLength={TEXT_MAX.note} />
      </label>
    </Modal>
  );
}

function InviteDialog({ onClose }: Closing) {
  const { own, project } = useDesk();
  const [draft, setDraft] = useState(() => format(own.dialog.invitationText, { name: project.name }));
  const [copied, setCopied] = useState(false);
  return (
    <Modal title={own.dialog.invitation} own={own} onClose={onClose}>
      <p className="note">{own.dialog.invitationNote}</p>
      <textarea aria-label={own.dialog.invitation} rows={8} value={draft} onChange={(event) => setDraft(event.target.value)} />
      <p>
        <button type="button" onClick={async () => setCopied(await copyText(draft))}>
          {copied ? own.dialog.textCopied : own.dialog.copyText}
        </button>
      </p>
    </Modal>
  );
}

function BriefDialog({ brief, source, onClose }: Extract<OpenDialog, { kind: "brief" }> & Closing) {
  const desk = useDesk();
  const { own, project, rows } = desk;
  const say = own.dialog;
  const { busy, error, send } = useChange(desk);
  const [kind, setKind] = useState<ImpactBriefKind>(brief?.kind ?? "pitch");
  const articles = rows.filter((row) => row.channel === "article" && row.relationship === "mention" && row.recordId);
  const chosen = new Set(brief ? brief.sources : articles.filter((row) => row.featured || row.recordId === source).map((row) => row.recordId));
  const save = (form: FormData) =>
    send(
      () =>
        saveBriefAction(project.id, brief?.id ?? null, {
          kind,
          title: text(form, "title"),
          audience: text(form, "audience"),
          targetUrl: text(form, "target"),
          body: text(form, "body"),
          sources: form.getAll("source").map(String),
          checked: ticked(form, "checked"),
        }),
      () => {
        desk.go("backlinks");
        onClose();
      },
    );
  return (
    <Modal title={say.brief} own={own} onClose={onClose} onSubmit={save} submit={say.saveBrief} busy={busy} error={error}>
      <Field label={say.angle} name="title" value={brief?.title ?? project.name} maxLength={TEXT_MAX.title} required />
      <Field label={say.target} name="target" value={brief?.targetUrl} placeholder="https://example.com/project" maxLength={TEXT_MAX.url} required />
      <Field label={say.topics} name="audience" value={brief?.audience} maxLength={TEXT_MAX.audience} required />
      <label>
        {say.opportunity}
        <select value={kind} onChange={(event) => setKind(event.target.value as ImpactBriefKind)}>
          {IMPACT_BRIEF_KINDS.map((key) => (
            <option key={key} value={key}>
              {own.backlinks.kinds[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {say.pitch}
        <textarea name="body" rows={4} defaultValue={brief?.body ?? ""} maxLength={TEXT_MAX.body} required />
      </label>
      <p className="note">{articles.length ? say.briefNote : say.noSources}</p>
      {articles.map((row) => (
        <label className="candidate" key={row.id}>
          <input type="checkbox" name="source" value={row.recordId ?? ""} defaultChecked={chosen.has(row.recordId)} />
          <span>
            {row.publisher}
            <small>{row.title}</small>
          </span>
        </label>
      ))}
      {kind === "follow_up" ? (
        <label className="candidate">
          <input type="checkbox" name="checked" /> {say.checked}
        </label>
      ) : null}
    </Modal>
  );
}

function RecordDialog({ brief, onClose }: Extract<OpenDialog, { kind: "record" }> & Closing) {
  const desk = useDesk();
  const { own, project } = desk;
  const { busy, error, send } = useChange(desk);
  return (
    <Modal title={own.dialog.recordTitle} own={own} onClose={onClose} onSubmit={(form) => send(() => recordBriefAction(project.id, brief.id, text(form, "url")), onClose)} submit={own.dialog.recordButton} busy={busy} error={error}>
      <p className="note">{own.dialog.recordNote}</p>
      <Field label={own.backlinks.url} name="url" placeholder="https://" maxLength={TEXT_MAX.url} required />
    </Modal>
  );
}

/**
 * "Find posts". The design's search was a simulation; this one is real and
 * says what it does: RepGet Network posts under the hashtag wait here for a
 * yes or a no. Posts on other networks are added by link.
 */
function FindDialog({ onClose }: Closing) {
  const desk = useDesk();
  const { own, project, pending, hidden, rows } = desk;
  const say = own.find;
  const { busy, error, send } = useChange(desk);
  const [left, setLeft] = useState<readonly string[]>([]);
  const [query, setQuery] = useState("");
  const collected = rows.filter((row) => row.networkPostId).length;
  const chosen = pending.flatMap((row) => (row.networkPostId && !left.includes(row.id) ? [row.networkPostId] : []));
  const decide = (posts: string[] | "pending", approval: "approved" | "hidden") => send(() => decidePostsAction(project.id, posts, approval));
  const post = (row: ManageRow) => (
    <>
      <ChannelIcon channel="network" />
      <span>
        {row.title}
        <small>
          {row.publisher} ·{" "}
          {counted(
            desk,
            desk.copy.spot.interactions,
            row.counts.slice(1).reduce<number>((sum, value) => sum + (value ?? 0), 0),
          )}{" "}
          ·{" "}
          <a href={hrefOf(row, desk.locale) ?? undefined} target="_blank" rel="noopener">
            {own.home.open} ↗
          </a>
        </small>
      </span>
    </>
  );
  const search = () => {
    desk.go("publications", { filters: NO_FILTERS, query });
    onClose();
  };
  return (
    <Modal title={say.title} own={own} onClose={onClose} error={error}>
      {project.topic ? (
        <>
          <h3>{format(say.underTopic, { topic: project.topic })}</h3>
          <p className="note">{counted(desk, say.counted, collected)}</p>
          {pending.length ? (
            <>
              <h3>
                {say.pending} · {pending.length}
              </h3>
              {pending.map((row) => (
                <label className="candidate" key={row.id}>
                  <input type="checkbox" checked={!left.includes(row.id)} onChange={() => setLeft((now) => (now.includes(row.id) ? now.filter((id) => id !== row.id) : [...now, row.id]))} />
                  {post(row)}
                </label>
              ))}
              <div className="buttons picker">
                <button type="button" className="hot" disabled={busy || !chosen.length} onClick={() => decide(chosen, "approved")}>
                  {say.approve} ({chosen.length})
                </button>
                <button type="button" disabled={busy || !chosen.length} onClick={() => decide(chosen, "hidden")}>
                  {say.hide}
                </button>
                {chosen.length < pending.length ? (
                  <button type="button" disabled={busy} onClick={() => decide("pending", "approved")}>
                    {say.approveAll}
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <p className="note">{format(say.nothing, { topic: project.topic })}</p>
          )}
        </>
      ) : (
        <div className="waiting">
          <span>{say.noTopic}</span>
          <button type="button" onClick={() => desk.open({ kind: "project" })}>
            {say.addTopic}
          </button>
        </div>
      )}
      {hidden.length ? (
        <details>
          <summary>
            {say.hiddenTitle} · {hidden.length}
          </summary>
          {hidden.map((row) => (
            <div className="candidate" key={row.id}>
              {post(row)}
              <button type="button" className="compact" disabled={busy} onClick={() => decide([row.networkPostId ?? ""], "approved")}>
                {say.restore}
              </button>
            </div>
          ))}
        </details>
      ) : null}
      <h3>{say.others}</h3>
      <p className="note">{say.othersText}</p>
      <button type="button" onClick={() => desk.open({ kind: "add" })}>
        ＋ {own.bar.add}
      </button>
      <h3>{say.saved}</h3>
      <div className="searchline">
        <input
          aria-label={say.saved}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            search();
          }}
          placeholder={own.list.search}
        />
        <button type="button" onClick={search}>
          {say.search}
        </button>
      </div>
    </Modal>
  );
}

export function DeskDialog({ dialog, leave, onClose }: { dialog: OpenDialog; leave: string } & Closing) {
  const desk = useDesk();
  switch (dialog.kind) {
    case "add":
      return <AddDialog {...dialog} onClose={onClose} />;
    case "totals":
      return <TotalsDialog row={dialog.row} onClose={onClose} />;
    case "brief":
      return <BriefDialog {...dialog} onClose={onClose} />;
    case "record":
      return <RecordDialog {...dialog} onClose={onClose} />;
    case "project":
      return <ProjectDialog words={desk} project={desk.project} leave={leave} onClose={onClose} />;
    case "commitments":
      return <CommitmentsDialog onClose={onClose} />;
    case "results":
      return <ResultsDialog onClose={onClose} />;
    case "invite":
      return <InviteDialog onClose={onClose} />;
    case "find":
      return <FindDialog onClose={onClose} />;
  }
}
