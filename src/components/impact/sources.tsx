"use client";

import { useState } from "react";

import { absoluteShareUrl } from "@/lib/club/post-rules";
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

const auditedNames = ({ copy }: Sheet): Record<Audited, string> => ({ views: copy.cards.views, interactions: copy.cards.interactions, rate: copy.cards.rate });

/** One of the three numbers worked out over some posts: the number, how it is made up, and each post's part in it. */
function calculation(sheet: Sheet, rows: ReportRow[], audited: Audited) {
  const { copy } = sheet;
  const words = copy.sources;
  const included = rows.filter((row) => !exclusion(row, audited));
  const left = rows.filter((row) => exclusion(row, audited));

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
  return { result, how, included, left, why, part };
}

function Contribution({ sheet, row, why, part }: { sheet: Sheet; row: ReportRow; why: (row: ReportRow) => string | null; part: (row: ReportRow) => string }) {
  const reason = why(row);
  if (!reason) return <b>{part(row)}</b>;
  return (
    <>
      <small>{sheet.copy.sources.out}</small>
      {reason}
    </>
  );
}

/** Title, channel, publisher and where the numbers come from: the first column of both tables. */
function Origin({ sheet, row, address = false }: { sheet: Sheet; row: ReportRow; address?: boolean }) {
  const { copy, figures } = sheet;
  const words = copy.sources;
  return (
    <>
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
      {address && row.url ? <small>{absoluteShareUrl(row.url)}</small> : null}
    </>
  );
}

/** What the section says before its first number. */
function Intro({ sheet, date }: { sheet: Sheet; date: string }) {
  const { copy, figures } = sheet;
  return (
    <>
      <div className="line">
        <h2>{copy.sections.sources}</h2>
        <span className="pin">
          {copy.sources.pin[figures]} · {date}
        </span>
      </div>
      <p className="note">
        {format(copy.sources.intro[figures], { name: sheet.name })}
        {figures === "automatic" || figures === "mixed" ? ` ${copy.notes.networkLive}` : null}
      </p>
    </>
  );
}

/** The section in the PDF: all three calculations, then every social post once with its part in each of the two that need explaining. */
export function SourcesOnPaper({ sheet, date }: { sheet: Sheet; date: string }) {
  const { copy, social } = sheet;
  const words = copy.sources;
  const names = auditedNames(sheet);
  const actions = calculation(sheet, social, "interactions");
  const rate = calculation(sheet, social, "rate");
  return (
    <section className="box audit">
      <Intro sheet={sheet} date={date} />
      {AUDITED.map((key) => {
        const { result, how, included, left } = calculation(sheet, social, key);
        return (
          <div className="math" key={key}>
            <div>
              <small>{names[key]}</small>
              <b>{result}</b>
            </div>
            <div>
              <strong>
                {format(words.included, { n: amount(sheet, included.length), total: amount(sheet, social.length) })} · {format(words.excluded, { n: amount(sheet, left.length) })}
              </strong>
              <small>{how}</small>
            </div>
          </div>
        );
      })}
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
              <th scope="col">{names.interactions}</th>
              <th scope="col">{names.rate}</th>
            </tr>
          </thead>
          <tbody>
            {social.map((row) => (
              <tr key={row.id}>
                <td>
                  <Origin sheet={sheet} row={row} address />
                </td>
                <td>{row.recordedOn}</td>
                {row.counts.map((value, index) => (
                  <td key={METRICS[index]}>{index === 3 && isRepost(row) ? words.out : amount(sheet, value)}</td>
                ))}
                {[actions, rate].map(({ why, part }, index) => (
                  <td key={index}>
                    <Contribution sheet={sheet} row={row} why={why} part={part} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {social.length ? null : <p>{copy.channelsEmpty}</p>}
      <p className="note">{words.closing}</p>
    </section>
  );
}

export function Sources({ sheet, date, start }: { sheet: Sheet; date: string; start: Audited }) {
  const { copy, social } = sheet;
  const words = copy.sources;
  const [audited, setAudited] = useState<Audited>(start);
  const [group, setGroup] = useState<Group>("all");
  const [availability, setAvailability] = useState<Availability>("all");
  const rows = inGroup(social, group).filter((row) => isAvailable(row, availability));
  const { result, how, included, left, why, part } = calculation(sheet, rows, audited);
  const names = auditedNames(sheet);

  return (
    <section className="box audit">
      <Intro sheet={sheet} date={date} />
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
            {[...included, ...left].map((row) => (
              <tr key={row.id}>
                <td>
                  <Origin sheet={sheet} row={row} />
                </td>
                <td>{row.recordedOn}</td>
                {row.counts.map((value, index) => (
                  <td key={METRICS[index]}>{index === 3 && isRepost(row) ? words.out : amount(sheet, value)}</td>
                ))}
                <td>
                  <Contribution sheet={sheet} row={row} why={why} part={part} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length ? null : <p>{words.empty}</p>}
      <p className="note">{words.closing}</p>
    </section>
  );
}
