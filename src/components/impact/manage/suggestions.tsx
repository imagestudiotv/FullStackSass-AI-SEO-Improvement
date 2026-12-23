"use client";

import { format } from "@/lib/i18n/format";
import { SUGGEST_COPY } from "@/lib/i18n/impact-suggest";
import { removeRowAction, setInReportAction } from "@/lib/impact/manage-actions";

import { ChannelIcon, day, refOf, useChange, useDesk } from "./shared";

/**
 * "Suggested by readers" (Daniel, 23 December 2026): the links readers sent
 * with the public report's "Suggest a publication" (lib/impact/suggest.ts).
 * "Add to report" approves one and puts it in the report (setInReport), where
 * its numbers are entered like any other row's; "Dismiss" deletes it
 * (removeRow). Until then a suggestion is in no number.
 */
export function Suggestions() {
  const desk = useDesk();
  const { project, suggestions, locale, own } = desk;
  const { busy, error, send } = useChange(desk);
  if (project.sample || suggestions.length === 0) return null;
  const words = SUGGEST_COPY[locale].dashboard;
  return (
    <section className="waiting suggestions" aria-labelledby="impact-suggestions">
      <div className="suggestionsHead">
        <b id="impact-suggestions">{format(words.title, { count: suggestions.length })}</b>
        <small>{words.text}</small>
      </div>
      <ul>
        {suggestions.map((row) => (
          <li key={row.id} className="candidate">
            <ChannelIcon channel={row.channel} />
            <span className="suggestionLink">
              <a href={row.url ?? undefined} target="_blank" rel="noopener noreferrer nofollow">
                {row.url} ↗
              </a>
              <small style={{ display: "block" }}>
                {row.suggesterEmail ? format(words.from, { email: row.suggesterEmail }) : words.anonymous} · {day(row.suggestedAt?.slice(0, 10) ?? row.recordedOn, locale)}
              </small>
            </span>
            <span className="suggestionButtons">
              <button type="button" className="hot compact" disabled={busy} onClick={() => send(() => setInReportAction(project.id, refOf(row), true), () => desk.say(own.notice.inPublic))}>
                {words.add}
              </button>
              <button type="button" className="compact" disabled={busy} onClick={() => send(() => removeRowAction(project.id, refOf(row)), () => desk.say(own.notice.removed))}>
                {words.dismiss}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="said bad" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
