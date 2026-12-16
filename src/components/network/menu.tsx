"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { switchActingProfileAction } from "@/lib/club/actions";
import type { NetworkDec8Copy } from "@/lib/i18n/network-dec8";

import { setTheme, useDarkTheme } from "@/components/theme-toggle";
import { activeMenuKey, type NetworkModal } from "@/lib/club/shell-rules";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { showToast } from "./profile-toast";
import { ShellIcon, type ShellIconName } from "./shell-icon";
import { openNetworkModal } from "./shell-events";

import "./shell.css";
import "./network-dec8.css";

/**
 * The design's right-hand "Network menu" (.network-right .sidebar): on a
 * wide screen a card beside the page, on a narrower one a drawer opened by
 * the "Menu" button above the page (MenuTrigger; they talk through a window
 * event so each stays where the design puts it). For a member its head is
 * the account button (design .side-profile: avatar, verified mark, level
 * tag, chevron) opening the account popup, and the Network Pro panel sits
 * under the groups; for a visitor the "Network" heading, locked items that
 * open the join prompt, and the line with the sign-up link.
 */

const OPEN_EVENT = "rgn-menu-open";

export type MenuItem = {
  key: string;
  label: string;
  href: string;
  icon: ShellIconName;
  /** A visitor's private item: the join prompt opens (the href, sign-in, is the no-script fallback). */
  locked?: boolean;
  count?: number;
  /** A button that opens a shell modal instead of a page ("Search Network"). */
  action?: NetworkModal;
  /** Its icon in the accent colour (Business Opportunities). */
  accent?: boolean;
};
export type MenuGroup = { label: string; items: MenuItem[] };

export type AccountMenuCopy = { accountMenu: string; myProfile: string; editProfile: string; credits: string; myReputation: string; lightMode: string; darkMode: string; verified: string };

export type MenuMember = {
  name: string;
  handle: string;
  logoUrl: string | null;
  href: string;
  editHref: string;
  creditsHref: string;
  reputationHref: string;
  verified: boolean;
  /** The level tag (design rpTag), rendered on the server. */
  tag: ReactNode;
  /** The profile acted as, and every profile the member may act as (the switcher; shown with two or more). */
  actingId: string;
  profiles: { id: string; name: string; handle: string; logoUrl: string | null; hidden: boolean }[];
  switcher: NetworkDec8Copy["switcher"];
};

export function MenuTrigger({ label, ariaLabel }: { label: string; ariaLabel: string }) {
  return (
    <button type="button" className="network-drawer-trigger" aria-label={ariaLabel} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      <Icon name="menu" />
      <span>{label}</span>
    </button>
  );
}

/**
 * The account popup (design account-menu): name and @handle, then - for a
 * member with several profiles - "Act as" with each of them (Daniel,
 * 2026-12-08: the Network acted as RepGet while he was on Image Studio;
 * lib/club/acting-choice.ts), then My profile, Edit my profile, Credits &
 * referrals, My reputation, Light/Dark mode.
 */
function AccountButton({ member, copy, onNavigate }: { member: MenuMember; copy: AccountMenuCopy; onNavigate: () => void }) {
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const dark = useDarkTheme();
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = button.current?.getBoundingClientRect();
      const box = popup.current;
      if (!anchor || !box) return;
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      setPlace({
        left: Math.max(8, Math.min(window.innerWidth - width - 8, anchor.right - width)),
        top: Math.max(8, Math.min(window.innerHeight - height - 8, anchor.bottom + 7)),
      });
    };
    place();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof MouseEvent && (popup.current?.contains(event.target as Node) || button.current?.contains(event.target as Node))) return;
      setOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);
  const go = () => {
    setOpen(false);
    onNavigate();
  };
  return (
    <>
      <button ref={button} type="button" className="side-profile" aria-label={copy.accountMenu} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Avatar name={member.name} handle={member.handle} logoUrl={member.logoUrl} />
        <div className="grow">
          <div className="name">
            {member.name}{" "}
            {member.verified ? (
              <span className="verified" title={copy.verified}>
                <Icon name="badge" className="sm" />
              </span>
            ) : null}
          </div>
          <div className="handle">@{member.handle}</div>
          <div style={{ marginTop: 3 }}>{member.tag}</div>
        </div>
        <Icon name="chevron" className="sm" />
      </button>
      {open ? (
        <div ref={popup} className="popup" role="menu" aria-label={copy.accountMenu} style={place ? { left: place.left, top: place.top } : { visibility: "hidden", left: 0, top: 0 }}>
          <div className="menuhead">
            <b>{member.name}</b>
            <div className="muted small">@{member.handle}</div>
          </div>
          {member.profiles.length > 1 ? (
            <div className="acting-switcher" role="group" aria-label={member.switcher.title}>
              <div className="acting-switcher-label">{member.switcher.title}</div>
              {member.profiles.map((profile) => {
                const current = profile.id === member.actingId;
                return (
                  <button
                    key={profile.id}
                    role="menuitemradio"
                    aria-checked={current}
                    type="button"
                    className={`acting-switcher-item ${current ? "current" : ""}`.trim()}
                    disabled={switching}
                    title={current ? member.switcher.current : undefined}
                    onClick={() => {
                      if (current) return setOpen(false);
                      startSwitch(async () => {
                        const result = await switchActingProfileAction(profile.id).catch(() => null);
                        if (!result?.ok) return showToast(member.switcher.failed, "error");
                        setOpen(false);
                        showToast(member.switcher.switched.replace("{name}", profile.name));
                        router.refresh();
                      });
                    }}
                  >
                    <Avatar name={profile.name} handle={profile.handle} logoUrl={profile.logoUrl} size="small" />
                    <span className="grow">
                      <span className="acting-switcher-name">{profile.name}</span>
                      <span className="muted small">
                        @{profile.handle}
                        {profile.hidden ? ` · ${member.switcher.hidden}` : ""}
                      </span>
                    </span>
                    {current ? <Icon name="check" className="sm" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          <Link role="menuitem" href={member.href} onClick={go}>
            <Icon name="user" /> {copy.myProfile}
          </Link>
          <Link role="menuitem" href={member.editHref} onClick={go}>
            <Icon name="edit" /> {copy.editProfile}
          </Link>
          <Link role="menuitem" href={member.creditsHref} onClick={go}>
            <Icon name="wallet" /> {copy.credits}
          </Link>
          <Link role="menuitem" href={member.reputationHref} onClick={go}>
            <Icon name="award" /> {copy.myReputation}
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setTheme(dark ? "light" : "dark");
              setOpen(false);
            }}
          >
            <ShellIcon name={dark ? "sun" : "moon"} />
            {dark ? copy.lightMode : copy.darkMode}
          </button>
        </div>
      ) : null}
    </>
  );
}

export function NetworkMenu({
  title,
  groups,
  active,
  guest,
  footer,
  closeLabel,
  member,
  accountCopy,
  proPanel,
}: {
  title: string;
  groups: MenuGroup[];
  /** The lit item; without it, worked out from the address (the dashboard's Network layout). */
  active?: string;
  /** The visitor's foot: "Unlock your personal tools." and the sign-up link; none for a member. */
  guest: { line: string; join: string; href: string } | null;
  footer: string;
  closeLabel: string;
  /** The member's acting profile, shown at the top as in the design's member view. */
  member: MenuMember | null;
  accountCopy: AccountMenuCopy;
  /** The member's Network Pro panel (design memberProPanel), rendered on the server. */
  proPanel?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? "";
  const lit = active ?? activeMenuKey(pathname, member?.handle ?? null);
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
          <AccountButton member={member} copy={accountCopy} onNavigate={() => setOpen(false)} />
        ) : (
          <div className="right-nav-heading">
            <span className="right-nav-icon">
              <Icon name="network" className="lg" />
            </span>
            <div>
              <b>{title}</b>
            </div>
          </div>
        )}
        <div className="divider" style={{ margin: 0 }} />
        {groups.map((group) => (
          <div className="side-group" key={group.label}>
            <div className="side-label">{group.label}</div>
            {group.items.map((item) =>
              item.action ? (
                <button
                  key={item.key}
                  type="button"
                  className={`navitem ${item.key === "search" ? "network-search-item" : ""}`.trim()}
                  onClick={() => {
                    setOpen(false);
                    openNetworkModal(item.action!);
                  }}
                >
                  <ShellIcon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              ) : (
                <Link
                  key={item.key}
                  className={`navitem ${item.accent ? "accent" : ""} ${lit === item.key ? "active" : ""}`.replace(/\s+/g, " ").trim()}
                  href={item.href}
                  aria-current={lit === item.key ? "page" : undefined}
                  onClick={(event) => {
                    setOpen(false);
                    if (item.locked) {
                      event.preventDefault();
                      openNetworkModal("join");
                    }
                  }}
                >
                  <ShellIcon name={item.icon} />
                  <span>{item.label}</span>
                  {item.locked ? (
                    <span className="guest-nav-lock">
                      <Icon name="lock" className="sm" />
                    </span>
                  ) : item.count ? (
                    <span className="navcount">{item.count}</span>
                  ) : null}
                </Link>
              ),
            )}
          </div>
        ))}
        {guest ? (
          <div className="n17-menu-guest">
            <p>{guest.line}</p>
            <a href={guest.href}>
              {guest.join} <Icon name="arrow" className="sm" />
            </a>
          </div>
        ) : (
          (proPanel ?? null)
        )}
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
