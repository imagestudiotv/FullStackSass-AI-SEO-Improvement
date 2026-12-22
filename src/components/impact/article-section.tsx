import type { ReactNode } from "react";

import { unique } from "@/lib/impact/calc";

import { counted, Title, type Sheet } from "./parts";

/**
 * "Article mentions" (design articleSection): on the Overview, alone as
 * "Press & articles", and as a portfolio's "Selected coverage". `printed`:
 * the PDF shows each address as text, because paper has no links.
 */
export function ArticleSection({ sheet, tools, id, printed = false }: { sheet: Pick<Sheet, "copy" | "locale" | "articles">; tools?: ReactNode; id?: string; printed?: boolean }) {
  const { articles } = sheet;
  const words = sheet.copy.articles;
  // Owned, external and partner articles are always named, the other kinds when there are any.
  const types = (["owned", "mention", "placement", "contributor", "repost", "unclassified"] as const)
    .map((key, index) => ({ key, always: index < 3, n: articles.filter((row) => row.relationship === key).length }))
    .filter((type) => type.always || type.n > 0);
  return (
    <section className="box mentions" id={id}>
      <div className="line">
        <h2>{words.title}</h2>
        <small>
          {counted(sheet, words.count, articles.length)} · {counted(sheet, words.publishers, unique(articles.map((row) => row.publisher)).length)}
        </small>
      </div>
      <p className="note">{types.map((type) => `${words.types[type.key]} ${type.n}`).join(" · ")}</p>
      {articles.map((row) => (
        <div className="row" key={row.id}>
          <div>
            <small>
              {row.publisher} · {words.types[row.relationship]} {row.featured ? <span className="pin">★ {words.featured}</span> : null} {row.backlink ? <span className="pin">{words.backlink}</span> : null} {row.credit ? <span className="pin">{words.credit}</span> : null}
            </small>
            <b>
              <Title row={row} />
            </b>
            {row.summary ? <small>{row.summary}</small> : null}
            {printed && row.url ? <small>{row.url}</small> : null}
          </div>
          <div className="by">
            <small>{row.counts[0] === null ? words.unavailable : counted(sheet, words.views, row.counts[0])}</small>
            {row.url && !printed ? (
              <a className="btn" href={row.url} target="_blank" rel="nofollow noopener noreferrer">
                {words.read} ↗
              </a>
            ) : null}
          </div>
        </div>
      ))}
      {articles.length ? null : <small>{words.empty}</small>}
      <p className="note">{words.note}</p>
      {tools}
    </section>
  );
}
