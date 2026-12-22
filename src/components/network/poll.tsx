"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { votePollAction } from "@/lib/club/engage-actions";
import { pollPercentages } from "@/lib/club/engage-rules";
import type { PollView } from "@/lib/club/polls";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { EngageIcon } from "./engage-icon";
import { askToJoin } from "./shell-events";

import "./network-feed17.css";

/**
 * A poll in a post (16 Dec 2026 design .poll-feature): the question and the
 * choices until one votes (one vote per profile, the author too - Daniel,
 * 2026-12-08), then the results as bars with one's own choice ticked; the
 * author also sees who voted for what (design poll-author-details). A poll
 * never closes (Daniel, 22 Dec 2026).
 */

export type PollCopy = EngageCopy["polls"] & { generic: string };

export function PollCard({ postId, question = null, initial, signIn, locale, copy }: { postId: string; /** The post's text. */ question?: ReactNode; initial: PollView; signIn: string | null; locale: Locale; copy: PollCopy }) {
  const [poll, setPoll] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (poll.options.length < 2) return null;
  const showResults = poll.mine !== null;
  const percentages = pollPercentages(poll.counts);
  return (
    <div className="n17-feature n17-poll" role="group" aria-label={copy.poll}>
      <span className="n17-feature-label">{DEC17_FEED_COPY[locale].cards.poll}</span>
      {question ? <h2>{question}</h2> : null}
      <div className="poll-choices">
        {poll.options.map((option, index) =>
          showResults ? (
            <div key={index} className={`poll-result ${poll.mine === index ? "my-vote" : ""}`.trim()}>
              <span className="poll-fill" style={{ width: `${percentages[index]}%` }} />
              <span className="poll-result-text">
                {option} {poll.mine === index ? <EngageIcon name="check" /> : null}
              </span>
              <b>{percentages[index]}%</b>
            </div>
          ) : (
            <button
              key={index}
              type="button"
              className="poll-choice"
              disabled={pending}
              onClick={() => {
                if (signIn) return askToJoin(signIn);
                setError(null);
                start(async () => {
                  const result = await votePollAction(postId, index);
                  if (result.ok) {
                    setPoll(result.poll);
                    toast.success(FEED_COPY[locale].polls.voteRecorded);
                  } else {
                    if (result.poll) setPoll(result.poll);
                    setError(copy.errors[result.error as keyof PollCopy["errors"]] ?? copy.generic);
                  }
                });
              }}
            >
              {option}
            </button>
          ),
        )}
      </div>
      <div className="poll-footer">
        <span>{format(poll.total === 1 ? copy.votesOne : copy.votesMany, { count: formatNumber(poll.total, locale) })}</span>
        <span>{poll.mine !== null ? copy.recorded : copy.choose}</span>
      </div>
      {poll.author && poll.voters && poll.voters.length > 0 ? (
        <details className="poll-author-details">
          <summary>{FEED_COPY[locale].polls.voters}</summary>
          {poll.voters.map((voter, index) => (
            <div key={`${voter.handle}-${index}`}>
              {voter.name} · {poll.options[voter.option] ?? ""}
            </div>
          ))}
        </details>
      ) : null}
      {error ? (
        <p className="rgn-error small" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
