"use client";

import { useState } from "react";

import { format } from "@/lib/i18n/format";
import { AUDITED, engagementRate, exclusion, externalOf, interactions, isRepost, METRICS, networkOf, total, type Audited, type ReportRow } from "@/lib/impact/calc";

import { amount, channelName, inSentence, percent, Select, Title, type Sheet } from "./parts";

/** "Sources & calculations" (design ledger): how a number is made up, post by post, and why a post is not part of it. */

const GROUPS = ["all", "owned", "external", "network"] as const;
type Group = (typeof GROUPS)[number];
const AVAILABLE = ["all", "linked", "evidence"] as const;
type Availability = (typeof AVAILABLE)[number];

function inGroup(rows: ReportRow[], group: Group): ReportRow[] {
  if (group === "owned") return rows.filter((row) => row.relationship === "owned");
  if (group === "external") return externalOf(rows);
  return group === "network" ? networkOf(rows) : rows;
}

const isAvailable = (row: ReportRow, availability: Availability) => availability === "all" || Boolean(availability === "linked" ? row.url : row.evidenceUrl);

export function Sources({ sheet, date, start }: { sheet: Sheet; date: string; start: Audited }) {
  const { copy, social, figures } = sheet;
  const words = copy.sources;
  const [audited, setAudited] = useState<Audited>(start);
  const [group, setGroup] = useState<Group>("all");
  const [availability, setAvailability] = useState<Availability>("all");
  const rows = inGroup(social, group).filter((row) => isAvailable(row, availability));
  const included = rows.filter((row) => !exclusion(row, audited));
  const left = rows.filter((row) => exclusion(row, audited));
  const names: Record<Audited, string> = { views: copy.cards.views, interactions: copy.cards.interactions, rate: copy.cards.rate };

  let result: string;
  let how: string;
  if (audited === "views") {
    result = amount(sheet, total(included, 0));
    how = format(words.views, { n: result });
  } else if (audited === "interactions") {
    result = amount(sheet, interactions(included));
    how = format(words.interactions, { list: [1, 2, 3, 4].map((index) => format(words.amount, { n: amount(sheet, total(included, index)), metric: inSentence(sheet, copy.metrics[METRICS[index]]) })).join(" · ") });
  } else {
    const rate = engagementRate(included);
    result = rate ? percent(sheet, rate.percent, 2) : copy.na;
    how = rate ? format(words.rate, { n: amount(sheet, rate.actions), views: amount(sheet, rate.views) }) : words.rateNone;
  }

  const why = (row: ReportRow): string | null => {
    const reason = exclusion(row, audited);
    if (!reason) return null;
    return reason.why === "missing" ? format(words.why.missing, { list: reason.metrics.map((metric) => inSentence(sheet, copy.metrics[metric])).join(", ") }) : words.why[reason.why];
  };
  /** What an included post adds to the number. */
  const part = (row: ReportRow): string => {
    if (audited === "views") return amount(sheet, row.counts[0]);
    if (audited === "interactions") return amount(sheet, interactions([row]));
    return `${amount(sheet, engagementRate([row])?.actions ?? null)} / ${amount(sheet, row.counts[0])}`;
  };

  return (
    <section className="box audit">
      <div className="line">
        <h2>{copy.sections.sources}</h2>
        <span className="pin">
          {words.pin[figures]} · {date}
        </span>
      </div>
      <p className="note">
        {format(words.intro[figures], { name: sheet.name })}
        {figures === "automatic" || figures === "mixed" ? ` ${copy.notes.networkLive}` : null}
      </p>
      <div className="by">
        {AUDITED.map((key) => (
          <button type="button" key={key} className={key === audited ? "picked" : undefined} aria-pressed={key === audited} onClick={() => setAudited(key)}>
            {names[key]}
          </button>
        ))}
      </div>
      <div className="by filterset">
        <Select<Group> label={words.group} value={group} options={GROUPS.map((key) => [key, words.groups[key]] as const)} onChange={setGroup} />
        <Select<Availability> label={words.availability} value={availability} options={AVAILABLE.map((key) => [key, words.available[key]] as const)} onChange={setAvailability} />
        <button
          type="button"
          onClick={() => {
            setGroup("all");
            setAvailability("all");
          }}
        >
          {copy.filters.reset}
        </button>
      </div>
      <div className="math" aria-live="polite">
        <div>
          <small>
            {group === "all" && availability === "all" ? words.campaign : words.selection} · {names[audited]}
          </small>
          <b>{result}</b>
        </div>
        <div>
          <strong>
            {format(words.included, { n: amount(sheet, included.length), total: amount(sheet, rows.length) })} · {format(words.excluded, { n: amount(sheet, left.length) })}
          </strong>
          <small>{how}</small>
        </div>
      </div>
      <p className="note">{words.filtersNote}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{words.publication}</th>
              <th scope="col">{words.recorded}</th>
              {METRICS.map((metric) => (
                <th scope="col" key={metric}>
                  {copy.metrics[metric]}
                </th>
              ))}
              <th scope="col">{words.contribution}</th>
            </tr>
          </thead>
          <tbody>
            {[...included, ...left].map((row) => {
              const reason = why(row);
              return (
                <tr key={row.id}>
                  <td>
                    <b>
                      <Title row={row} />
                    </b>
                    <small>
                      {channelName(copy, row.channel)} · {row.publisher} · {copy.relationships[row.relationship]}
                    </small>
                    <small>
                      {words.source[figures === "sample" ? "sample" : row.source]} · {row.url ? words.linked : words.unlinked}
                      {row.evidenceUrl ? (
                        <>
                          {" · "}
                          <a href={row.evidenceUrl} target="_blank" rel="nofollow noopener noreferrer">
                            {words.evidence} ↗
                          </a>
                        </>
                      ) : null}
                    </small>
                  </td>
                  <td>{row.recordedOn}</td>
                  {row.counts.map((value, index) => (
                    <td key={METRICS[index]}>{index === 3 && isRepost(row) ? words.out : amount(sheet, value)}</td>
                  ))}
                  <td>
                    {reason ? (
                      <>
                        <small>{words.out}</small>
                        {reason}
                      </>
                    ) : (
                      <b>{part(row)}</b>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length ? null : <p>{words.empty}</p>}
      <p className="note">{words.closing}</p>
    </section>
  );
}
