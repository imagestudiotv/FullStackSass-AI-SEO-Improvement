"use client";

import { useState } from "react";

import { RP_LEVELS } from "@/lib/club/engage-config";
import { rpLevel } from "@/lib/club/engage-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { Modal } from "./modal";
import { RankEmblem, ShieldCheck } from "./rank";
import type { RankCopy } from "./rank-copy";

// The copy builder lives in rank-copy.ts: server code calls it, and a function exported from this client file cannot run on the server.
export type { RankCopy } from "./rank-copy";

/**
 * The reputation emblem beside an author's name (design postRankBadge); a
 * click opens the five levels with the author's own marked (design rankInfo).
 */
export function RankButton({
  name,
  handle,
  logoUrl,
  total,
  locale,
  copy,
  label,
  outline = false,
}: {
  name: string;
  handle: string;
  logoUrl: string | null;
  total: number;
  locale: Locale;
  copy: RankCopy;
  /** A text link in place of the emblem (the profile's "View level", design rpSummary). */
  label?: string;
  /** The profile header's plain outline shield in place of the coloured emblem (Daniel's v3 design). */
  outline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const state = rpLevel(total);
  const levelName = copy.levels[state.level.key].name;
  return (
    <>
      {label ? (
        <button type="button" className="textlink" onClick={() => setOpen(true)}>
          {label}
        </button>
      ) : (
        <button type="button" className="post-rank" title={levelName} aria-label={format(copy.badgeLabel, { name, level: levelName })} onClick={() => setOpen(true)}>
          {outline ? <ShieldCheck /> : <RankEmblem level={state.level} />}
        </button>
      )}
      {open ? (
        <Modal title={copy.title} size="wide" closeLabel={copy.close} onClose={() => setOpen(false)}>
          <div className="rank-modal-member">
            <Avatar name={name} handle={handle} logoUrl={logoUrl} />
            <div className="grow">
              <b>{name}</b>
              <div className="muted small">@{handle}</div>
            </div>
            <span className="rp-tag rank-label" style={{ ["--rank" as string]: state.level.color }}>
              <RankEmblem level={state.level} />
              <span>{levelName}</span>
            </span>
          </div>
          <div className="rank-guide">
            {RP_LEVELS.map((level, index) => (
              <div key={level.key} className={`rank-guide-row ${state.index === index ? "current" : ""}`.trim()}>
                <RankEmblem level={level} />
                <div className="grow">
                  <b>{copy.levels[level.key].name}</b>
                  <small>{copy.levels[level.key].desc}</small>
                </div>
                <div className="rank-guide-threshold">
                  <b>{format(copy.thresholdPlus, { amount: formatNumber(level.min, locale) })}</b>
                  {state.index === index ? <small>{copy.currentLevel}</small> : null}
                </div>
              </div>
            ))}
          </div>
          <div className="row between" style={{ marginTop: 16 }}>
            <span className="muted small">{format(copy.earnedTotal, { amount: formatNumber(state.total, locale) })}</span>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
