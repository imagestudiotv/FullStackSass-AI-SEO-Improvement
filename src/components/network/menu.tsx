"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Avatar } from "./avatar";
import { Icon, type IconName } from "./icon";

/**
 * The design's right-hand "Network menu" (.network-right .sidebar): on a
 * wide screen a card beside the page, on a narrower one a drawer opened by
 * the "Menu" button above the page (MenuTrigger; they talk through a window
 * event so each stays where the design puts it).
 */

const OPEN_EVENT = "rgn-menu-open";

export type MenuItem = { key: string; label: string; href: string; icon: IconName; locked?: boolean; count?: number };
export type MenuGroup = { label: string; items: MenuItem[] };

export function MenuTrigger({ label, ariaLabel }: { label: string; ariaLabel: string }) {
  return (
    <button type="button" className="network-drawer-trigger" aria-label={ariaLabel} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      <Icon name="menu" />
      <span>{label}</span>
    </button>
  );
}

export function NetworkMenu({
  title,
  subtitle,
  groups,
  active,
  note,
  footer,
  closeLabel,
  member,
}: {
  title: string;
  subtitle: string;
  groups: MenuGroup[];
  active: string;
  /** The visitor's "Join for free to unlock..." line; none for a member. */
  note: string | null;
  footer: string;
  closeLabel: string;
  /** The member's acting profile, shown at the top as in the design's member view. */
  member: { name: string; handle: string; logoUrl: string | null; href: string } | null;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className={`mobile-shade ${open ? "open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label={title}>
        {member ? (
          <Link className="side-profile" href={member.href} onClick={() => setOpen(false)}>
            <Avatar name={member.name} handle={member.handle} logoUrl={member.logoUrl} />
            <div className="grow">
              <div className="name">{member.name}</div>
              <div className="handle">@{member.handle}</div>
            </div>
          </Link>
        ) : (
          <div className="right-nav-heading">
            <span className="right-nav-icon">
              <Icon name="network" className="lg" />
            </span>
            <div>
              <b>{title}</b>
              <small>{subtitle}</small>
            </div>
          </div>
        )}
        <div className="divider" style={{ margin: 0 }} />
        {groups.map((group) => (
          <div className="side-group" key={group.label}>
            <div className="side-label">{group.label}</div>
            {group.items.map((item) => (
              <Link key={item.key} className={`navitem ${active === item.key ? "active" : ""}`} href={item.href} onClick={() => setOpen(false)}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {item.locked ? (
                  <span className="guest-nav-lock">
                    <Icon name="lock" className="sm" />
                  </span>
                ) : item.count ? (
                  <span className="navcount">{item.count}</span>
                ) : null}
              </Link>
            ))}
          </div>
        ))}
        {note ? (
          <div className="guest-side-note">
            <Icon name="shield" className="sm" />
            <span>{note}</span>
          </div>
        ) : null}
        <div className="sidebar-footer">
          <span>{footer}</span>
          {open ? (
            <button type="button" className="textlink" onClick={() => setOpen(false)} style={{ marginLeft: "auto" }}>
              {closeLabel}
            </button>
          ) : null}
        </div>
      </aside>
    </>
  );
}
