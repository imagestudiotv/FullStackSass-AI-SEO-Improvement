"use client";

import { useState, type ReactNode } from "react";

import { ACHIEVEMENT_CATEGORIES } from "@/lib/club/engage-config";
import type { Achievement } from "@/lib/club/engage-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";

import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { Modal } from "./modal";

/**
 * Achievements (design achievementTile, achievementCollection,
 * achievementDetail): a grid of medals, each opening its detail; the
 * collection with All / Unlocked / Locked filters grouped by category.
 */

export type AchievementsCopy = EngageCopy["achievements"] & { close: string };

type Owner = { name: string; handle: string; logoUrl: string | null };
type Filter = "all" | "unlocked" | "locked";
type Open = { kind: "detail"; id: string; from: Filter | null } | { kind: "collection"; filter: Filter } | null;

function Tile({ item, copy, locale, onOpen }: { item: Achievement; copy: AchievementsCopy; locale: Locale; onOpen: () => void }) {
  const words = copy.items[item.id] ?? { name: item.id, desc: "" };
  return (
    <button
      type="button"
      className={`rp-badge achievement-tile ${item.earned ? "earned" : "locked"}`}
      style={{ ["--medal" as string]: item.color }}
      aria-label={`${words.name} — ${item.earned ? copy.unlocked : copy.locked}`}
      onClick={onOpen}
    >
      <span className="rp-medal achievement-medal">
        <EngageIcon name={item.icon} className="xl" />
        {item.earned ? null : (
          <span className="achievement-lock">
            <EngageIcon name="lock" className="sm" />
          </span>
        )}
      </span>
      <b>{words.name}</b>
      <small>{words.desc}</small>
      <span className="rp-badge-status">
        {item.earned ? copy.unlocked : `${formatNumber(Math.min(item.progress, item.target), locale)} / ${formatNumber(item.target, locale)}`}
      </span>
    </button>
  );
}

export function AchievementGrid({
  owner,
  items,
  copy,
  locale,
  onlyEarned = false,
  showOpener = false,
  mini = false,
  head,
}: {
  owner: Owner;
  items: Achievement[];
  copy: AchievementsCopy;
  locale: Locale;
  onlyEarned?: boolean;
  /** The "N achievements unlocked" button that opens the collection. */
  showOpener?: boolean;
  /** The rail's summary (design rpSummary full): up to 6 earned medals instead of the grid. */
  mini?: boolean;
  /** A section heading: the opener then sits beside it in a .section-head row (design reputation page and profile tab). */
  head?: ReactNode;
}) {
  const [open, setOpen] = useState<Open>(null);
  const earned = items.filter((item) => item.earned).length;
  const shown = onlyEarned ? items.filter((item) => item.earned) : items;
  const detail = open?.kind === "detail" ? items.find((item) => item.id === open.id) : null;
  const filter = open?.kind === "collection" ? open.filter : "all";
  const opener = showOpener ? (
    <button type="button" className="achievement-open" onClick={() => setOpen({ kind: "collection", filter: "all" })}>
      <b>{format(copy.openCollection, { count: earned })}</b>
      <EngageIcon name="arrow" className="sm" />
    </button>
  ) : null;
  const visible = items.filter((item) => filter === "all" || (filter === "unlocked" ? item.earned : !item.earned));
  return (
    <>
      {head ? (
        <div className="section-head">
          {head}
          {opener}
        </div>
      ) : (
        opener
      )}
      {mini ? (
        <div className="rp-mini-badges">
          {items
            .filter((item) => item.earned)
            .slice(0, 6)
            .map((item) => {
              const name = copy.items[item.id]?.name ?? item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="achievement-mini"
                  title={name}
                  aria-label={name}
                  style={{ ["--medal" as string]: item.color }}
                  onClick={() => setOpen({ kind: "detail", id: item.id, from: null })}
                >
                  <EngageIcon name={item.icon} />
                </button>
              );
            })}
        </div>
      ) : shown.length ? (
        <div className="rp-badges collection-grid">
          {shown.map((item) => (
            <Tile key={item.id} item={item} copy={copy} locale={locale} onOpen={() => setOpen({ kind: "detail", id: item.id, from: null })} />
          ))}
        </div>
      ) : (
        <p className="muted small">{copy.none}</p>
      )}
      {open?.kind === "collection" ? (
        <Modal title={copy.title} size="wide" closeLabel={copy.close} onClose={() => setOpen(null)}>
          <div className="achievement-collection-hero">
            <div className="row">
              <Avatar name={owner.name} handle={owner.handle} logoUrl={owner.logoUrl} size="large" round />
              <div className="grow">
                <b>{owner.name}</b>
                <small>@{owner.handle}</small>
              </div>
              <div className="achievement-total">
                <b>
                  {earned}
                  <span>/{items.length}</span>
                </b>
                <small>{copy.unlocked}</small>
              </div>
            </div>
            <div className="achievement-collection-progress">
              <span style={{ width: `${items.length ? (100 * earned) / items.length : 0}%` }} />
            </div>
          </div>
          <div className="achievement-filters">
            {(["all", "unlocked", "locked"] as const).map((value) => (
              <button key={value} type="button" className={value === filter ? "active" : ""} onClick={() => setOpen({ kind: "collection", filter: value })}>
                {value === "all" ? copy.all : value === "unlocked" ? copy.unlocked : copy.locked}{" "}
                <span>{value === "all" ? items.length : value === "unlocked" ? earned : items.length - earned}</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? <p className="muted small">{copy.noneFilter}</p> : null}
          {ACHIEVEMENT_CATEGORIES.map((category) => {
            const group = visible.filter((item) => item.category === category);
            if (group.length === 0) return null;
            const all = items.filter((item) => item.category === category);
            return (
              <section className="achievement-group" key={category}>
                <div className="row between">
                  <h3>{copy.categories[category]}</h3>
                  <span>{format(copy.groupCount, { earned: all.filter((item) => item.earned).length, total: all.length })}</span>
                </div>
                <div className="achievement-collection-grid">
                  {group.map((item) => (
                    <Tile key={item.id} item={item} copy={copy} locale={locale} onOpen={() => setOpen({ kind: "detail", id: item.id, from: filter })} />
                  ))}
                </div>
              </section>
            );
          })}
        </Modal>
      ) : null}
      {detail ? (
        <Modal title={copy.items[detail.id]?.name ?? detail.id} size="narrow" closeLabel={copy.close} onClose={() => setOpen(null)}>
          <div className="achievement-detail">
            <div className={`achievement-detail-art ${detail.earned ? "" : "locked"}`.trim()} style={{ ["--medal" as string]: detail.color }}>
              <EngageIcon name={detail.icon} className="xl" />
            </div>
            <span className="achievement-detail-status">
              <EngageIcon name={detail.earned ? "checkcircle" : "lock"} className="sm" /> {detail.earned ? copy.unlocked : copy.locked}
            </span>
            <h2>{copy.items[detail.id]?.name ?? detail.id}</h2>
            <p>{copy.items[detail.id]?.desc ?? ""}</p>
            <div className="achievement-detail-progress">
              <div className="row between">
                <span>{copy.progress}</span>
                <b>
                  {formatNumber(Math.min(detail.progress, detail.target), locale)} / {formatNumber(detail.target, locale)}
                </b>
              </div>
              <div className="achievement-collection-progress">
                <span style={{ width: `${Math.min(100, (100 * Math.min(detail.progress, detail.target)) / detail.target)}%` }} />
              </div>
            </div>
            <small>
              {copy.categories[detail.category]} · {owner.name}
            </small>
          </div>
          <div className="form-footer">
            <button type="button" className="btn primary full" onClick={() => setOpen({ kind: "collection", filter: open?.kind === "detail" && open.from ? open.from : "all" })}>
              <EngageIcon name="arrowleft" className="sm" /> {copy.allAchievements}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
