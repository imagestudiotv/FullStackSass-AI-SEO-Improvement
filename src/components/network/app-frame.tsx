import Link from "next/link";
import type { ReactNode } from "react";

import type { OwnedProfile } from "@/lib/club/ownership";
import type { EngageCopy } from "@/lib/i18n/network-engage";

import { EngageIcon } from "./engage-icon";

import "./network.css";
import "./network-dec12.css";
import "./network-dec16.css";
import "./engage.css";
import "./network-phone.css";

/**
 * The frame of the engagement wave's signed-in pages (inside the dashboard
 * shell, like /network/messages): the design's page head (pageHead) and,
 * for a member with several websites, the "as" picker (?as=<profile id>).
 */
export function AppFrame({ eyebrow, title, subtitle, action, children }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="rgn rgn-in-app">
      <div className="rgn-app">
        <div className="page-head">
          <div>
            <div className="eyebrow">{eyebrow}</div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {action ?? null}
        </div>
        {children}
      </div>
    </div>
  );
}

export function NoProfile({ copy }: { copy: EngageCopy }) {
  return (
    <div className="panel empty">
      <EngageIcon name="user" />
      <h3>{copy.common.noProfileTitle}</h3>
      <p>{copy.common.noProfileBody}</p>
      <Link className="btn primary" href="/websites/new">
        <EngageIcon name="plus" /> {copy.common.addWebsite}
      </Link>
    </div>
  );
}

/** "As" picker for a member with several profiles (a GET form, like the messages page). */
export function ProfilePicker({ owned, current, label }: { owned: OwnedProfile[]; current: string; label: string }) {
  if (owned.length < 2) return null;
  return (
    <form className="rgn-filters" method="get">
      <label className="muted small" htmlFor="as">
        {label}
      </label>
      <select id="as" className="sort" name="as" defaultValue={current}>
        {owned.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.businessName} (@{profile.handle})
          </option>
        ))}
      </select>
      <button type="submit" className="btn sm">
        OK
      </button>
    </form>
  );
}
