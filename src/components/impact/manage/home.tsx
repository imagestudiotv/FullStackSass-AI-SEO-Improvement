"use client";

import Link from "next/link";
import { useState } from "react";

import { counted } from "@/components/impact/parts";
import { format } from "@/lib/i18n/format";
import type { ManageListCard } from "@/lib/impact/manage-types";

import { ProjectDialog } from "./dialogs";
import type { Words } from "./shared";

import "./manage.css";

/** /dashboard/impact: a workspace's projects, or what RepGet Impact is for a workspace without a paid plan. */

const PLANS = "/billing#plan";

type Props = Words & {
  projects: ManageListCard[];
  /** Null: no limit. */
  limit: number | null;
  used: number;
  /** Projects per plan, for the locked view. */
  plans: { name: string; projects: number }[];
};

export function ImpactHome({ projects, limit, used, plans, ...words }: Props) {
  const { own } = words;
  const [creating, setCreating] = useState(false);
  if (limit === 0 && projects.length === 0) return <Locked {...words} plans={plans} />;
  const room = limit === null || used < limit;
  const steps = own.steps;
  return (
    <div className="rgm">
      <div className="row homehead">
        <div>
          <h1>{own.title}</h1>
          <p>{own.home.intro}</p>
        </div>
        {room ? (
          <button type="button" className="hot" onClick={() => setCreating(true)}>
            ＋ {own.home.create}
          </button>
        ) : null}
      </div>
      <small>{limit === null ? own.home.unlimited : format(own.home.used, { used, limit })}</small>
      {room ? null : (
        <div className="waiting">
          <span>{limit === 0 ? own.home.noPlan : own.home.full}</span>
          <Link className="button" href={PLANS}>
            {own.home.plans}
          </Link>
        </div>
      )}
      {projects.length ? (
        <div className="cards">
          {projects.map((project) => (
            <Link className="box card" key={project.id} href={`/dashboard/impact/${project.id}`}>
              <div className="art">
                {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own picture, already sized when it was uploaded */}
                {project.coverUrl ? <img src={project.coverUrl} alt="" loading="lazy" /> : null}
              </div>
              <div className="inside">
                <h2>{project.name}</h2>
                <small>{[project.preparedBy, project.topic ? `#${project.topic}` : ""].filter(Boolean).join(" · ")}</small>
                {project.publications === null ? null : <small>{counted(words, own.home.publications, project.publications)}</small>}
                <div className="buttons">
                  <span className="tag">{project.removed ? own.home.down : project.isPublic ? own.home.isPublic : own.home.isPrivate}</span>
                  {project.sample ? <span className="tag">{own.home.sample}</span> : null}
                  {project.featured ? <span className="tag">{own.home.featured}</span> : null}
                  {project.waiting ? <span className="tag">{counted(words, own.home.waiting, project.waiting)}</span> : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <section className="box steps">
          <h2>{own.home.emptyTitle}</h2>
          <p className="note">{own.home.emptyText}</p>
          <ol>
            {(
              [
                [steps.create, own.home.intro],
                [steps.hashtag, steps.hashtagText],
                [steps.approve, steps.approveText],
                [steps.links, steps.linksText],
                [steps.publish, steps.publishText],
              ] as const
            ).map(([title, text], index) => (
              <li key={title} className={index === 0 ? "next" : undefined}>
                <i aria-hidden="true">{index + 1}</i>
                <b>{title}</b>
                <small>{text}</small>
                {index === 0 && room ? (
                  <button type="button" className="compact hot" onClick={() => setCreating(true)}>
                    {own.home.create}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      )}
      {creating ? <ProjectDialog words={words} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function Locked({ plans, ...words }: Words & Pick<Props, "plans">) {
  const { own } = words;
  return (
    <div className="rgm">
      <section className="box locked">
        <div>
          <span className="tag">{own.title}</span>
          <h1>{own.locked.title}</h1>
          <p>{own.locked.text}</p>
          <ul>
            {own.locked.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <Link className="button hot" href={PLANS}>
            {own.home.plans}
          </Link>
        </div>
        <aside>
          <h2>{own.locked.plansTitle}</h2>
          <dl>
            {plans.map((plan) => (
              <div key={plan.name}>
                <dt>{plan.name}</dt>
                <dd>{counted(words, own.locked.tier, plan.projects)}</dd>
              </div>
            ))}
          </dl>
          <small>{own.locked.trial}</small>
        </aside>
      </section>
    </div>
  );
}
