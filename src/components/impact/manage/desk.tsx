"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { amount, channelName, counted } from "@/components/impact/parts";
import { absoluteShareUrl } from "@/lib/club/post-rules";
import { format } from "@/lib/i18n/format";
import { countsForRate, externalOf, isConnectedChannel, isRepost, METRICS, socialOf, total, type ConnectedChannel } from "@/lib/impact/calc";
import { offeredChannels, TEXT_MAX, type ImpactChannel } from "@/lib/impact/config";
import { impactPath } from "@/lib/impact/links";
import { clearReportAction, featureRowAction, publishProjectAction, refreshConnectedAction, refreshVideosAction, removeRowAction, saveRowAction, setInReportAction } from "@/lib/impact/manage-actions";
import { isPublicRow, type ManageRow } from "@/lib/impact/manage-types";

import { ConnectedTools } from "./connected-tools";
import { CountFields } from "./dialogs";
import { savePublicHtml } from "./exports";
import { ChannelIcon, connectedSaid, copyText, Field, refOf, refusal, RelationshipFields, RowLink, SourceLine, text, ticked, useChange, useDesk } from "./shared";
import { uploadPicture } from "./upload";

/** Link tables, External engagement and Visibility (design desk, externalDesk, review, adminTable, integrity). */

/** Takes a publication out of the project after asking; a Network post is hidden, not deleted. */
export function useRemove() {
  const desk = useDesk();
  const change = useChange(desk);
  const { own, project } = desk;
  const remove = (row: ManageRow) => {
    if (window.confirm(row.networkPostId ? own.dialog.hideSure : own.dialog.removeSure)) change.send(() => removeRowAction(project.id, refOf(row)), () => desk.say(own.notice.removed));
  };
  return { ...change, remove };
}

/** "Public", on or off. It shows the new state at once and goes back when the server refuses. */
export function PublicBox({ row, label }: { row: ManageRow; label?: string }) {
  const desk = useDesk();
  const { own, project } = desk;
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [busy, start] = useTransition();
  const on = busy && wanted !== null ? wanted : isPublicRow(row);
  return (
    <input
      type="checkbox"
      aria-label={label ?? format(own.table.publicLabel, { title: row.title })}
      checked={on}
      disabled={busy}
      onChange={(event) => {
        const next = event.target.checked;
        setWanted(next);
        start(async () => {
          const answer = await setInReportAction(project.id, refOf(row), next).catch(() => ({ ok: false as const, error: "generic" as const }));
          if (!answer.ok) desk.say(refusal(desk, answer));
        });
      }}
    />
  );
}

function AdminTable({ rows }: { rows: readonly ManageRow[] }) {
  const desk = useDesk();
  const { copy, own, go, project } = desk;
  const { busy, error, remove } = useRemove();
  // An article marked featured comes first here and in the public report (Daniel, 22 Dec 2026).
  const feature = useChange(desk);
  return (
    <>
      <p className="said bad" role="alert">
        {error || feature.error}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{own.table.publication}</th>
              <th scope="col">{own.table.type}</th>
              {METRICS.map((metric) => (
                <th scope="col" key={metric}>
                  {copy.metrics[metric]}
                </th>
              ))}
              <th scope="col">{own.table.isPublic}</th>
              <th scope="col">{own.table.manage}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <RowLink row={row} />
                  <small>
                    {row.publisher} · {row.handle || channelName(copy, row.channel)}
                  </small>
                  <SourceLine row={row} />
                  {row.evidence ? (
                    <small>
                      <a href={row.evidence} target="_blank" rel="nofollow noopener noreferrer">
                        {row.shareEvidence && isPublicRow(row) ? own.table.shared : own.table.kept} ↗
                      </a>
                    </small>
                  ) : null}
                </td>
                <td>{copy.relationships[row.relationship]}</td>
                {row.counts.map((value, index) => (
                  <td key={METRICS[index]}>{amount(desk, value)}</td>
                ))}
                <td>
                  <PublicBox row={row} />
                </td>
                <td>
                  {row.channel === "article" && row.recordId ? (
                    <>
                      <button type="button" className="compact" aria-pressed={row.featured} disabled={feature.busy} onClick={() => feature.send(() => featureRowAction(project.id, row.recordId ?? "", !row.featured))}>
                        {row.featured ? `★ ${own.mentions.pinned}` : `☆ ${own.mentions.feature}`}
                      </button>{" "}
                    </>
                  ) : null}
                  <button type="button" className="compact" onClick={() => go("tables", { edit: row })}>
                    {own.table.edit}
                  </button>{" "}
                  <button type="button" className="compact" disabled={busy} onClick={() => remove(row)}>
                    {own.table.remove}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length ? null : <p className="note">{own.table.empty}</p>}
      </div>
    </>
  );
}

/** One row of a channel: a new one, or `row` being changed. */
function LineForm({ channel, row, onDone }: { channel: ImpactChannel; row: ManageRow | null; onDone: (saved: boolean) => void }) {
  const desk = useDesk();
  const { own, project } = desk;
  const words = own.desk;
  const { busy, error, setError, send } = useChange(desk);
  const [evidence, setEvidence] = useState(row?.evidence ?? "");
  const [uploading, setUploading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const live = row ? row.networkPostId !== null : channel === "network";
  const article = channel === "article";
  useEffect(() => {
    if (row) form.current?.scrollIntoView({ block: "center" });
  }, [row]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploading(true);
    const result = await uploadPicture(file, "evidence", project.id);
    setUploading(false);
    if ("url" in result) setEvidence(result.url);
    else setError(refusal(desk, result));
  };
  const save = (data: FormData) => {
    const inReport = ticked(data, "inReport");
    send(
      () =>
        saveRowAction(project.id, row ? refOf(row) : null, {
          url: row?.networkPostId ? row.url : text(data, "url"),
          channel,
          // Not asked in the form any more: the row keeps its own; a new one gets the brand and a title from its address on the server.
          publisher: article ? text(data, "publisher") : (row?.publisher ?? ""),
          handle: article ? text(data, "handle") : (row?.handle ?? ""),
          title: article ? text(data, "title") : (row?.title ?? ""),
          relationship: text(data, "relationship"),
          original: text(data, "original") || null,
          counts: METRICS.map((metric) => text(data, metric)),
          recordedOn: text(data, "recordedOn") || project.today,
          evidence,
          shareEvidence: ticked(data, "shareEvidence"),
          inReport,
        }),
      ({ review, secret, youtube, connected }) => {
        desk.say(
          [
            inReport ? own.notice.savedPublic : own.notice.savedPrivate,
            review ? own.notice.review : "",
            secret ? own.notice.secret : "",
            youtube === "refused" ? own.youtube.refused : "",
            ...connectedSaid(desk, connected),
          ]
            .filter(Boolean)
            .join(" "),
        );
        onDone(true);
      },
    );
  };
  return (
    <form
      ref={form}
      className="lineform"
      onSubmit={(event) => {
        event.preventDefault();
        save(new FormData(event.currentTarget));
      }}
    >
      {live ? (
        <>
          <div className="wide">
            <Field label={words.link} name="url" value={row?.url ? absoluteShareUrl(row.url) : ""} placeholder="https://www.repget.com/post/..." maxLength={TEXT_MAX.url} readOnly={Boolean(row)} required />
            <RelationshipFields row={row ?? undefined} short />
          </div>
          <p className="note">{row ? words.networkRow : words.network}</p>
        </>
      ) : (
        <>
          {article ? (
            <>
              <div className="wide">
                <Field label={words.link} name="url" value={row?.url} placeholder="https://..." inputMode="url" maxLength={TEXT_MAX.url} required={!row || row.url !== null} />
                <Field label={words.publisher} name="publisher" value={row?.publisher} placeholder={words.publisherHint} maxLength={TEXT_MAX.publisher} required />
                <Field label={words.account} name="handle" value={row?.handle} placeholder="@profile" maxLength={TEXT_MAX.handle} />
              </div>
              <div className="wide">
                <Field label={words.postTitle} name="title" value={row?.title} placeholder={words.postTitleHint} maxLength={TEXT_MAX.title} required />
                <RelationshipFields row={row ?? undefined} article />
                <Field label={words.recordedOn} name="recordedOn" type="date" max={project.today} value={row?.recordedOn ?? project.today} required />
              </div>
            </>
          ) : (
            // A post: its link, what it is to the brand and the day. Publisher, account and title come by themselves (Daniel, 22 Dec 2026).
            <div className="wide">
              <Field label={words.link} name="url" value={row?.url} placeholder="https://..." inputMode="url" maxLength={TEXT_MAX.url} required={!row || row.url !== null} />
              <RelationshipFields row={row ?? undefined} short />
              <Field label={words.recordedOn} name="recordedOn" type="date" max={project.today} value={row?.recordedOn ?? project.today} required />
            </div>
          )}
          <CountFields row={row ?? undefined} article={article} className="metrics" />
          <div className="proof">
            <label>
              {words.evidence}
              <input value={evidence} onChange={(event) => setEvidence(event.target.value)} placeholder="https://..." maxLength={TEXT_MAX.url} />
            </label>
            <div className="buttons picker">
              <label>
                <span className="button">{uploading ? words.uploading : words.upload}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void upload(event.target.files?.[0])} />
              </label>
              {evidence ? (
                <>
                  <a href={evidence} target="_blank" rel="nofollow noopener noreferrer">
                    {words.seeEvidence} ↗
                  </a>
                  <button type="button" className="plain" onClick={() => setEvidence("")}>
                    {words.removeEvidence}
                  </button>
                </>
              ) : null}
            </div>
            <label className="check">
              <input type="checkbox" name="shareEvidence" defaultChecked={row?.shareEvidence} /> {words.share}
            </label>
            <small>{words.evidenceNote}</small>
          </div>
        </>
      )}
      <div className="row head">
        <label className="check">
          <input type="checkbox" name="inReport" defaultChecked={row ? row.inReport : false} /> {words.inReport}
        </label>
        <div className="buttons">
          {row ? (
            <button type="button" onClick={() => onDone(false)}>
              {words.cancel}
            </button>
          ) : null}
          <button type="submit" className="hot" disabled={busy || uploading}>
            {busy ? own.dialog.saving : row ? words.saveRow : `＋ ${words.addRow}`}
          </button>
        </div>
      </div>
      {live ? null : <small>{row?.source === "youtube" ? words.youtubeRow : row?.source === "connected" ? format(words.connectedRow, { platform: channelName(desk.copy, channel) }) : words.manual}</small>}
      <p className="said bad" role="alert">
        {error}
      </p>
    </form>
  );
}

/** "Link tables": a table per network, with the form that fills it. */
export function LinkTables({ channel, editing, onChannel, onEditing }: { channel: ImpactChannel; editing: ManageRow | null; onChannel: (channel: ImpactChannel) => void; onEditing: (row: ManageRow | null) => void }) {
  const desk = useDesk();
  const { copy, own, rows, youtube } = desk;
  // A saved form starts empty again.
  const [turn, setTurn] = useState(0);
  // Featured articles first, then in the order they were added.
  const mine = rows.filter((row) => row.channel === channel).sort((a, b) => (channel === "article" ? Number(b.featured) - Number(a.featured) : 0));
  return (
    <section className="box desk">
      <div className="row head">
        <div>
          <h2>{own.desk.title}</h2>
          <small>{own.desk.text}</small>
        </div>
        <button type="button" onClick={() => desk.open({ kind: "add", channel })}>
          {own.desk.paste}
        </button>
      </div>
      <div className="picks">
        {offeredChannels([channel, ...rows.map((row) => row.channel)]).map((key) => (
          <button type="button" key={key} aria-pressed={key === channel} onClick={() => onChannel(key)}>
            <ChannelIcon channel={key} />
            {channelName(copy, key)} <small>{rows.filter((row) => row.channel === key).length}</small>
          </button>
        ))}
      </div>
      <div className="row head">
        <div className="buttons">
          <ChannelIcon channel={channel} />
          <h2>{channelName(copy, channel)}</h2>
          <small>{counted(desk, own.home.publications, mine.length)}</small>
        </div>
        <small>{format(own.desk.shared, { n: mine.filter(isPublicRow).length })}</small>
      </div>
      {channel === "youtube" ? <YouTubeNote on={youtube} videos={mine.length} /> : null}
      {isConnectedChannel(channel) ? <ConnectedNote channel={channel} posts={mine.length} /> : null}
      {isConnectedChannel(channel) ? <ConnectedTools channel={channel} rows={mine} /> : null}
      <LineForm
        key={`${channel}:${editing?.id ?? "new"}:${turn}`}
        channel={channel}
        row={editing}
        onDone={() => {
          onEditing(null);
          setTurn((now) => now + 1);
        }}
      />
      <AdminTable rows={mine} />
    </section>
  );
}

/** Where YouTube's numbers come from, and "Refresh". */
function YouTubeNote({ on, videos }: { on: boolean; videos: number }) {
  const desk = useDesk();
  const { own, project } = desk;
  const words = own.youtube;
  const { busy, error, send } = useChange(desk);
  const refresh = () =>
    send(
      () => refreshVideosAction(project.id),
      ({ videos: done }) => {
        if (done.state !== "done") return desk.say(done.state === "no_key" ? words.off : words[done.state]);
        desk.say([format(words.done, { updated: done.updated, checked: done.checked }), done.missing ? counted(desk, words.missing, done.missing) : ""].filter(Boolean).join(" "));
      },
    );
  return (
    <div className="row head">
      <p className="note">{on ? words.on : words.off}</p>
      {on && videos ? (
        <button type="button" className="compact" disabled={busy} onClick={refresh}>
          {words.refresh}
        </button>
      ) : null}
      <span className="said bad" role="alert">
        {error}
      </span>
    </div>
  );
}

/** Where a platform's numbers come from: the connected account, with "Refresh", or a link to connect it. */
function ConnectedNote({ channel, posts }: { channel: ConnectedChannel; posts: number }) {
  const desk = useDesk();
  const { own, project, connected } = desk;
  const words = own.connected;
  const platform = channelName(desk.copy, channel);
  const link = connected.channels[channel];
  const say = (text: string) => format(text, { platform });
  const { busy, error, send } = useChange(desk);
  const refresh = () =>
    send(
      () => refreshConnectedAction(project.id, channel),
      ({ posts: done }) => {
        if (done.state !== "done") return desk.say([say(words[done.state]), done.unreadable ? counted(desk, words.unreadable, done.unreadable, { platform }) : ""].filter(Boolean).join(" "));
        desk.say(
          [
            format(words.done, { updated: done.updated, checked: done.checked }),
            done.missing ? counted(desk, words.missing, done.missing) : "",
            done.unreadable ? counted(desk, words.unreadable, done.unreadable, { platform }) : "",
            done.importing ? say(words.importing) : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
      },
    );
  const hint = channel === "linkedin" || channel === "bluesky" ? words.hints[channel] : "";
  return (
    <div className="row head">
      <p className="note">
        {say(!connected.on ? words.off : link.connected ? words.on : words.notConnected)}
        {hint ? ` ${hint}` : ""}
      </p>
      {connected.on && !link.connected && link.connectHref ? (
        <a className="button compact" href={link.connectHref}>
          {say(words.connect)}
        </a>
      ) : null}
      {connected.on && link.connected && posts ? (
        <button type="button" className="compact" disabled={busy} onClick={refresh}>
          {say(words.refresh)}
        </button>
      ) : null}
      <span className="said bad" role="alert">
        {error}
      </span>
    </div>
  );
}

/** "External engagement": what other people posted, added by hand. */
export function ExternalDesk() {
  const desk = useDesk();
  const { copy, own, shown, open } = desk;
  const rows = externalOf(shown);
  const numbers: [string, number | null][] = [
    [copy.spot.posts, rows.length],
    [copy.metrics.views, total(rows, 0)],
    [copy.metrics.comments, total(rows, 2)],
    [own.external.publicRows, rows.filter(isPublicRow).length],
  ];
  return (
    <section className="box desk">
      <div className="row head">
        <div>
          <h2>{own.tabs.external}</h2>
          <small>{own.external.text}</small>
        </div>
        <button type="button" className="hot" onClick={() => open({ kind: "add", relationship: "mention" })}>
          ＋ {own.external.add}
        </button>
      </div>
      <div className="ampstats">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <b>{amount(desk, value)}</b>
            {label}
          </div>
        ))}
      </div>
      <AdminTable rows={rows} />
      <p className="note">{own.external.note}</p>
    </section>
  );
}

/** "Visibility": the public report's state, its link, what is in it and what is missing. */
export function Visibility() {
  const desk = useDesk();
  const { copy, own, rows, project, address } = desk;
  const words = own.visibility;
  const { busy, error, send } = useChange(desk);
  const [copied, setCopied] = useState(false);
  const open = rows.filter(isPublicRow);
  const social = socialOf(open);
  const rate = social.filter(countsForRate).length;
  const numbers: [string, number][] = [
    [copy.stats.posts, social.length],
    [words.withUrl, social.filter((row) => row.url).length],
    [words.withEvidence, social.filter((row) => row.shareEvidence && row.evidence).length],
    [words.forRate, rate],
  ];
  return (
    <section className="box desk">
      <div className="row head">
        <div>
          <h2>{words.title}</h2>
          <small>
            {format(words.count, { n: open.length, total: rows.length })} · {counted(desk, words.external, externalOf(open).length)}
          </small>
        </div>
        <div className="buttons">
          {project.removed ? null : (
            <a className="button" href={impactPath(desk.locale, project.slug)} target="_blank" rel="noopener">
              {words.preview} ↗
            </a>
          )}
          <button type="button" disabled={!open.length} onClick={() => savePublicHtml(desk, rows, address)}>
            {words.download}
          </button>
          <button type="button" className={project.isPublic ? "" : "hot"} disabled={busy} onClick={() => send(() => publishProjectAction(project.id, !project.isPublic))}>
            {project.isPublic ? words.unpublish : words.publish}
          </button>
        </div>
      </div>
      <p className="said bad" role="alert">
        {error}
      </p>
      <div className="sharelink">
        <i className={`dot${project.isPublic && !project.removed ? " on" : ""}`} aria-hidden="true" />
        <span>{project.removed ? words.down : project.isPublic ? words.live : words.hidden}</span>
        <code>{address}</code>
        <button type="button" className="compact" onClick={async () => setCopied(await copyText(address))}>
          {copied ? words.copied : words.copy}
        </button>
      </div>
      <p className="note">{words.text}</p>
      <div className="proof">
        <h2>{words.before}</h2>
        <p className="note">{project.sample ? words.beforeSample : words.beforeText}</p>
        <div className="ampstats">
          {numbers.map(([label, value]) => (
            <div key={label}>
              <b>{amount(desk, value)}</b>
              {label}
            </div>
          ))}
        </div>
        <small>{format(words.excluded, { n: social.filter((row) => isRepost(row) || !countsForRate(row)).length })}</small>
      </div>
      <button type="button" className="clear" disabled={busy || !open.length} onClick={() => send(() => clearReportAction(project.id))}>
        {words.clear}
      </button>
      <AdminTable rows={rows} />
    </section>
  );
}
