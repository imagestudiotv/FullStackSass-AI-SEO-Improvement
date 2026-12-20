"use client";

import { useState } from "react";

import { amount, counted } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import { IMPACT_BRIEF_STAGES, TEXT_MAX } from "@/lib/impact/config";
import { deleteBriefAction, readyBriefAction, trackArticleAction } from "@/lib/impact/manage-actions";
import { isPublicRow, type ManageBrief } from "@/lib/impact/manage-types";

import { PublicBox, useRemove } from "./desk";
import { briefText } from "./exports";
import { copyText, day, Field, RowLink, text, ticked, useChange, useDesk } from "./shared";

/** The Backlinks tab (design backlinkBox, opportunities): articles that link to the customer, and texts for publishers. */

function Tracker() {
  const desk = useDesk();
  const { copy, own, project, rows, locale, go } = desk;
  const words = own.backlinks;
  const { busy, error, send } = useChange(desk);
  const removal = useRemove();
  const [said, setSaid] = useState("");
  const tracked = rows.filter((row) => row.channel === "article" && row.backlink).reverse();
  const track = (form: HTMLFormElement) => {
    const data = new FormData(form);
    setSaid("");
    send(
      () => trackArticleAction(project.id, { source: text(data, "source"), relationship: text(data, "relationship"), inReport: ticked(data, "inReport"), title: text(data, "title"), publisher: text(data, "publisher"), target: text(data, "target") }),
      ({ added, inReport, secret }) => {
        form.reset();
        setSaid([added ? own.notice.trackedNew : own.notice.trackedKnown, inReport ? own.notice.inPublic : own.notice.inPrivate, secret ? own.notice.secret : ""].filter(Boolean).join(" "));
      },
    );
  };
  return (
    <section className="box panel linkTracker wrapping">
      <div className="row">
        <div>
          <small className="overtitle">{words.eyebrow}</small>
          <h2>{words.title}</h2>
        </div>
        <button type="button" onClick={() => go("mentions")}>
          {words.see} ↗
        </button>
      </div>
      <p className="note">{words.text}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          track(event.currentTarget);
        }}
      >
        <label htmlFor="impact-source">{words.url}</label>
        <div className="linkLine">
          <input id="impact-source" name="source" placeholder="https://publisher.com/article" inputMode="url" autoComplete="off" maxLength={TEXT_MAX.url} required />
          <button type="submit" className="hot" disabled={busy}>
            ＋ {words.track}
          </button>
        </div>
        <div className="linkLine settings">
          <select name="relationship" aria-label={words.type}>
            <option value="mention">{copy.relationships.mention}</option>
            <option value="placement">{copy.relationships.placement}</option>
          </select>
          <label className="check">
            <input type="checkbox" name="inReport" /> {own.desk.inReport}
          </label>
        </div>
        <details>
          <summary>{words.more}</summary>
          <div className="extraFields">
            <Field label={words.articleTitle} name="title" placeholder={words.articleTitleHint} maxLength={TEXT_MAX.title} />
            <Field label={own.desk.publisher} name="publisher" placeholder={words.publisherHint} maxLength={TEXT_MAX.publisher} />
            <Field label={words.target} name="target" placeholder="https://yourwebsite.com/project" maxLength={TEXT_MAX.url} />
          </div>
        </details>
        <p className="said" role="status">
          {said}
        </p>
        <p className="said bad" role="alert">
          {error}
        </p>
      </form>
      <div className="row">
        <h3>{format(words.tracked, { n: tracked.length })}</h3>
        <small>{format(words.public, { n: tracked.filter(isPublicRow).length })}</small>
      </div>
      <p className="said bad" role="alert">
        {removal.error}
      </p>
      {tracked.map((row) => (
        <div className="row entry" key={row.id}>
          <div className="who">
            <small>
              {row.publisher} · {copy.relationships[row.relationship]} · {day(row.trackedOn ?? row.recordedOn, locale)}
            </small>
            <h3>
              <RowLink row={row} />
            </h3>
            {row.destinationUrl ? <small>{format(words.targetLine, { url: row.destinationUrl })}</small> : null}
            <small>{format(own.mentions.clicks, { workspace: amount(desk, row.workspaceClicks), report: amount(desk, row.reportClicks) })}</small>
          </div>
          <div className="buttons">
            <label className="check">
              <PublicBox row={row} /> {own.table.isPublic}
            </label>
            <button type="button" className="compact" onClick={() => go("tables", { edit: row })}>
              {own.table.edit}
            </button>
            <button type="button" className="compact" disabled={removal.busy} onClick={() => removal.remove(row)}>
              {own.table.remove}
            </button>
          </div>
        </div>
      ))}
      {tracked.length ? null : <p className="note">{words.empty}</p>}
      <p className="note">
        {words.note} {own.mentions.clicksNote}
      </p>
    </section>
  );
}

function Brief({ brief }: { brief: ManageBrief }) {
  const desk = useDesk();
  const { own, project, rows, open } = desk;
  const words = own.backlinks;
  const { busy, error, send } = useChange(desk);
  const [copied, setCopied] = useState(false);
  return (
    <div className="row entry">
      <div className="who">
        <span className="tag">{words.stages[brief.stage]}</span>
        <h3>{brief.title}</h3>
        <small>
          {brief.audience} · {counted(desk, words.sourceCount, brief.sources.length)} · {words.kinds[brief.kind]}
        </small>
        <p className="note">{format(words.targetLine, { url: brief.targetUrl })}</p>
        {brief.liveUrl ? (
          <a href={brief.liveUrl} target="_blank" rel="nofollow noopener noreferrer">
            {words.readLive} ↗
          </a>
        ) : null}
        <p className="said bad" role="alert">
          {error}
        </p>
      </div>
      <div className="buttons">
        <button type="button" className="compact" onClick={() => open({ kind: "brief", brief })}>
          {own.table.edit}
        </button>
        <button type="button" className="compact" onClick={async () => setCopied(await copyText(briefText(desk, brief, rows)))}>
          {copied ? own.dialog.textCopied : words.exportBrief}
        </button>
        {brief.stage === "draft" ? (
          <button type="button" className="compact" disabled={busy} onClick={() => send(() => readyBriefAction(project.id, brief.id))}>
            {words.ready}
          </button>
        ) : null}
        {brief.stage === "ready" ? (
          <button type="button" className="compact" onClick={() => open({ kind: "record", brief })}>
            {words.record}
          </button>
        ) : null}
        <button
          type="button"
          className="compact"
          disabled={busy}
          onClick={() => {
            if (window.confirm(own.dialog.removeBriefSure)) send(() => deleteBriefAction(project.id, brief.id));
          }}
        >
          {own.table.remove}
        </button>
      </div>
    </div>
  );
}

export function Backlinks() {
  const { own, project, rows, open, go } = useDesk();
  const words = own.backlinks;
  const articles = rows.filter((row) => row.channel === "article" && row.relationship === "mention").sort((a, b) => Number(b.featured) - Number(a.featured));
  return (
    <>
      <Tracker />
      <section className="box panel opportunities wrapping">
        <div className="row head">
          <div>
            <small className="overtitle">{words.briefsEyebrow}</small>
            <h2>{words.grow}</h2>
          </div>
          <button type="button" className="hot" onClick={() => open({ kind: "brief" })}>
            ＋ {words.create}
          </button>
        </div>
        <p className="note">{words.growText}</p>
        <div className="paths">
          <div>
            <h3>{words.earn}</h3>
            <p>{words.earnText}</p>
            <button type="button" onClick={() => open({ kind: "brief" })}>
              {words.earnButton} ↗
            </button>
          </div>
          <div>
            <h3>{words.follow}</h3>
            <p>{words.followText}</p>
            <button type="button" onClick={() => go("mentions")}>
              {words.followButton} ↗
            </button>
          </div>
        </div>
        <h3>{words.pipeline}</h3>
        <div className="ampstats">
          {IMPACT_BRIEF_STAGES.map((stage) => (
            <div key={stage}>
              <b>{project.briefs.filter((brief) => brief.stage === stage).length}</b>
              {words.stages[stage]}
            </div>
          ))}
        </div>
        {project.briefs.map((brief) => (
          <Brief key={brief.id} brief={brief} />
        ))}
        {project.briefs.length ? null : <p className="note">{words.noBriefs}</p>}
        <h3>{words.sources}</h3>
        <p className="note">{words.sourcesNote}</p>
        {articles.map((row) => (
          <div className="row entry" key={row.id}>
            <div className="who">
              <b>{row.publisher}</b>
              <div>
                <RowLink row={row} />
              </div>
            </div>
            <button type="button" className="compact" onClick={() => open({ kind: "brief", source: row.recordId ?? undefined })}>
              {words.use}
            </button>
          </div>
        ))}
        {articles.length ? null : <p className="note">{own.dialog.noSources}</p>}
      </section>
    </>
  );
}
