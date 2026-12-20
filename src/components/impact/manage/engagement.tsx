"use client";

import { useState, type ReactNode } from "react";

import { amount, channelName, counted } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import { articlesOf, barWidth, isArticle, isRepost, profilesOf, socialOf, total, unique } from "@/lib/impact/calc";
import { featureRowAction } from "@/lib/impact/manage-actions";
import type { ManageRow } from "@/lib/impact/manage-types";

import { saveHandout } from "./exports";
import { ChannelIcon, Entry, NO_FILTERS, RowLink, useChange, useDesk } from "./shared";

/** Delivery & results, Mentions, Amplification and Contributors (design delivery, mentions, amplify, people). */

function Head({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <>
      <div className="row head">
        <h2>{title}</h2>
        {children}
      </div>
      <p className="note">{text}</p>
    </>
  );
}

export function Delivery() {
  const desk = useDesk();
  const { copy, own, rows, project, open } = desk;
  const words = own.delivery;
  const agreed = project.commitments.reduce((sum, item) => sum + item.agreed, 0);
  const goals = project.commitments.map((goal) => ({ ...goal, rows: rows.filter((row) => row.relationship === "owned" && row.channel === goal.channel) }));
  const met = goals.reduce((sum, goal) => sum + Math.min(goal.agreed, goal.rows.length), 0);
  const mentions = rows.filter((row) => row.relationship === "mention");
  const beyond: [string, ManageRow[]][] = [
    [words.posts, socialOf(mentions)],
    [words.articles, articlesOf(mentions)],
    [words.reposts, rows.filter(isRepost)],
    [words.contributors, rows.filter((row) => row.relationship === "contributor")],
  ];
  const { results } = project;
  return (
    <section className="box deliver">
      <div className="row head">
        <div>
          <small className="overtitle">{words.eyebrow}</small>
          <h2>{words.title}</h2>
        </div>
        <button type="button" className="compact" onClick={() => open({ kind: "commitments" })}>
          {words.edit}
        </button>
      </div>
      <div className="deliverygrid">
        <div>
          <h3>{agreed ? format(words.met, { done: met, total: agreed }) : words.start}</h3>
          <p className="note">{words.text}</p>
          {goals.map((goal) => {
            const left = goal.agreed - goal.rows.length;
            const state = left === 0 ? words.complete : format(left > 0 ? words.due : words.extra, { n: Math.abs(left) });
            return (
              <details className="goal" key={goal.channel}>
                <summary>
                  <div className="row">
                    <div className="buttons">
                      <ChannelIcon channel={goal.channel} />
                      <b>{goal.channel === "article" ? words.ownArticles : channelName(copy, goal.channel)}</b>
                    </div>
                    <b>
                      {goal.rows.length} / {goal.agreed} · {state}
                    </b>
                  </div>
                  <div className="track">
                    <span style={{ width: `${barWidth(goal.rows.length, goal.agreed)}%` }} />
                  </div>
                  <small>{goal.rows.length ? words.view : words.awaiting}</small>
                </summary>
                {goal.rows.map((row) => (
                  <Entry key={row.id} row={row} />
                ))}
              </details>
            );
          })}
        </div>
        <aside>
          <h3>{words.beyond}</h3>
          <p className="note">{words.beyondText}</p>
          {beyond.map(([label, list]) => (
            <details className="earnt" key={label}>
              <summary>
                <b>{list.length}</b> {label}
              </summary>
              {list.map((row) => (
                <Entry key={row.id} row={row} />
              ))}
            </details>
          ))}
        </aside>
      </div>
      <div className="row head">
        <h3>{words.results}</h3>
        <button type="button" className="compact" onClick={() => open({ kind: "results" })}>
          {words.editResults}
        </button>
      </div>
      <div className="results">
        {(["visits", "inquiries", "bookings"] as const).map((key) => (
          <div key={key}>
            <strong>{amount(desk, results[key])}</strong>
            {words[key]}
          </div>
        ))}
      </div>
      <p className="note">
        {project.sample ? words.sample : words.self} · {results.note || words.noNote} {words.cause}
      </p>
    </section>
  );
}

const MODES = ["all", "tracked", "pinned", "credit"] as const;

/** An article about the project. `lead`: it names the customer directly. */
function Story({ row }: { row: ManageRow }) {
  const desk = useDesk();
  const { copy, own, project, go, open } = desk;
  const words = own.mentions;
  const { busy, error, send } = useChange(desk);
  const host = row.url ? new URL(row.url).hostname.replace(/^www\./, "") : "";
  return (
    <div className={`story${row.credit ? " lead" : ""}`}>
      <div className="storybody">
        <div className="kicker">
          {row.backlink ? <span className="tag">{row.relationship === "placement" ? copy.relationships.placement : copy.articles.backlink}</span> : null} {[row.publisher, row.language || host].filter(Boolean).join(" · ")}{" "}
          {row.credit ? <span className="tag">{copy.articles.credit}</span> : null}
        </div>
        <h3>
          <RowLink row={row} />
        </h3>
        <div className="storycopy">{row.summary || host}</div>
        <div className="note">{format(words.clicks, { workspace: amount(desk, row.workspaceClicks), report: amount(desk, row.reportClicks) })}</div>
        <p className="said bad" role="alert">
          {error}
        </p>
      </div>
      <div className="storyactions">
        <RowLink row={row} className="read">
          {copy.articles.read}
        </RowLink>
        <button type="button" className="compact" onClick={() => open({ kind: "brief", source: row.recordId ?? undefined })}>
          {words.brief}
        </button>
        <button type="button" className="compact" aria-pressed={row.featured} disabled={busy || !row.recordId} onClick={() => send(() => featureRowAction(project.id, row.recordId ?? "", !row.featured))}>
          {row.featured ? `★ ${words.pinned}` : `☆ ${words.feature}`}
        </button>
        <button type="button" className="compact" onClick={() => (row.backlink ? go("tables", { edit: row }) : open({ kind: "totals", row }))}>
          {own.table.edit}
        </button>
      </div>
    </div>
  );
}

export function Mentions() {
  const desk = useDesk();
  const { own, shown, open } = desk;
  const words = own.mentions;
  const [mode, setMode] = useState<(typeof MODES)[number]>("all");
  const articles = articlesOf(shown)
    .filter((row) => row.relationship === "mention" || row.backlink)
    .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.backlink) - Number(a.backlink));
  const of = { all: articles, tracked: articles.filter((row) => row.backlink), pinned: articles.filter((row) => row.featured), credit: articles.filter((row) => row.credit) };
  const posts = socialOf(shown).filter((row) => row.relationship === "mention");
  return (
    <>
      <section className="box panel press">
        <div className="row head">
          <div>
            <small className="overtitle">{words.eyebrow}</small>
            <h2>{words.title}</h2>
          </div>
          <div className="buttons">
            <button type="button" onClick={() => open({ kind: "add", channel: "article", relationship: "mention" })}>
              ＋ {words.add}
            </button>
            <button type="button" className="hot" disabled={!of.pinned.length} onClick={() => saveHandout(desk, of.pinned)}>
              {format(words.export, { n: of.pinned.length })}
            </button>
          </div>
        </div>
        <p className="note">{words.text}</p>
        <div className="buttons choosers">
          {MODES.map((key) => (
            <button type="button" key={key} aria-pressed={key === mode} onClick={() => setMode(key)}>
              {words[key]} · {of[key].length}
            </button>
          ))}
        </div>
        {of[mode].map((row) => (
          <Story key={row.id} row={row} />
        ))}
        {of[mode].length ? null : <p className="note">{words.empty}</p>}
        <p className="note">{words.clicksNote}</p>
      </section>
      <section className="box panel">
        <Head title={words.social} text={words.socialText}>
          <button type="button" className="compact" onClick={() => open({ kind: "add", relationship: "mention" })}>
            ＋ {words.addSocial}
          </button>
        </Head>
        {posts.map((row) => (
          <Entry key={row.id} row={row} />
        ))}
        {posts.length ? null : <small>{words.none}</small>}
      </section>
    </>
  );
}

export function Amplification() {
  const desk = useDesk();
  const { copy, own, shown, rows, open } = desk;
  const words = own.amplification;
  const social = socialOf(shown);
  const reposts = social.filter(isRepost);
  const originalOf = (repost: ManageRow) => (repost.originalId ? rows.find((row) => row.recordId === repost.originalId) : undefined);
  const originals = unique([...reposts.map(originalOf).filter((row): row is ManageRow => row !== undefined), ...social.filter((row) => !isRepost(row) && (row.counts[3] ?? 0) > 0)]);
  const waiting = reposts.filter((row) => !originalOf(row));
  return (
    <section className="box panel">
      <Head title={own.tabs.amplification} text={words.text}>
        <button type="button" className="hot" onClick={() => open({ kind: "add", relationship: "repost" })}>
          ＋ {words.add}
        </button>
      </Head>
      <div className="ampstats">
        <div>
          <b>{amount(desk, total(social, 3))}</b> {copy.strip.shares}
        </div>
        <div>
          <b>{amount(desk, reposts.length)}</b> {copy.strip.reposts}
        </div>
        <div>
          <b>{amount(desk, total(reposts, 0))}</b> {words.views}
        </div>
      </div>
      <p className="note">{words.note}</p>
      {originals.map((row) => {
        const children = reposts.filter((repost) => originalOf(repost) === row);
        return (
          <details className="repostof" key={row.id} open={children.length > 0}>
            <summary>
              {row.publisher} · {row.title}
              <small>
                {channelName(copy, row.channel)} · {shown.includes(row) ? format(words.shares, { n: amount(desk, row.counts[3]) }) : words.outside} · {counted(desk, words.reposts, children.length)}
              </small>
            </summary>
            {children.map((repost) => (
              <Entry key={repost.id} row={repost} />
            ))}
            {children.length ? null : <p className="note">{words.noReposts}</p>}
          </details>
        );
      })}
      {waiting.length ? (
        <>
          <h3>{words.waiting}</h3>
          {waiting.map((row) => (
            <Entry key={row.id} row={row} />
          ))}
        </>
      ) : null}
      {originals.length || reposts.length ? null : <p>{words.empty}</p>}
    </section>
  );
}

export function Contributors() {
  const desk = useDesk();
  const { copy, own, shown, open, go } = desk;
  const words = own.contributors;
  const rows = shown.filter((row) => row.relationship === "contributor");
  const articles = rows.filter(isArticle);
  return (
    <section className="box panel">
      <Head title={own.tabs.contributors} text={words.text}>
        <div className="buttons">
          <button type="button" onClick={() => open({ kind: "invite" })}>
            {words.invite}
          </button>
          <button type="button" className="hot" onClick={() => open({ kind: "add", relationship: "contributor" })}>
            ＋ {words.add}
          </button>
        </div>
      </Head>
      {unique(rows.map((row) => row.publisher)).map((publisher) => {
        const own = rows.filter((row) => row.publisher === publisher);
        return (
          <div key={publisher}>
            <h3>
              {publisher} · {counted(desk, copy.profiles, profilesOf(own))}
            </h3>
            {own.map((row) => (
              <Entry key={row.id} row={row} />
            ))}
          </div>
        );
      })}
      {rows.length ? null : <small>{words.empty}</small>}
      {articles.length ? (
        <button type="button" className="plain" onClick={() => go("publications", { filters: { ...NO_FILTERS, channel: "article" } })}>
          {copy.articles.title} ↗
        </button>
      ) : null}
    </section>
  );
}
