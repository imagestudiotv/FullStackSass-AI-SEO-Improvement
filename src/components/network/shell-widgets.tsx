"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { mobileActive, type NetworkModal } from "@/lib/club/shell-rules";

import { Icon } from "./icon";
import { focusSearch, wantSearchFocus } from "./search-focus";
import { openNetworkModal } from "./shell-events";
import { ShellIcon, type ShellIconName } from "./shell-icon";

/**
 * The shell's small browser pieces (design shell): a button that opens a
 * shell modal, the floating "Back to top" (shown after 350px of scroll),
 * the phone's bottom bar (Feed, Explore, Create, Reputation, Profile), and
 * the invitation link's field with its copy button.
 */

export function OpenModalButton({ modal, className, children, label }: { modal: NetworkModal; className?: string; children: ReactNode; label?: string }) {
  return (
    <button type="button" className={className} aria-label={label} onClick={() => openNetworkModal(modal)}>
      {children}
    </button>
  );
}

/** The magnifier beside the phone's "Menu" button (16 Dec 2026 design .ns-mobile-search): Search Network, its field ready to type in. */
export function PhoneSearchLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      className="n17-phone-search"
      href={href}
      aria-label={label}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (focusSearch()) event.preventDefault();
        else wantSearchFocus();
      }}
    >
      <Icon name="search" />
    </Link>
  );
}

/** Phones (shell.css): the round button floats over the text column. */
const PHONE_QUERY = "(max-width: 740px)";

/**
 * Whether Back to top shows (design updateBackToTop): from 350px of scroll. On a phone it sits over
 * the text (15 Dec 2026: over a profile's About while reading), so there it shows only while the
 * reader scrolls back up, the moment they look for the top, and steps aside as they read on.
 */
export function backToTopShown(y: number, previousY: number, phone: boolean, wasShown: boolean): boolean {
  if (y < 350) return false;
  if (!phone) return true;
  if (y < previousY - 4) return true;
  if (y > previousY + 4) return false;
  return wasShown;
}

/** Design #backToTop / updateBackToTop: hidden until the page is scrolled 350px. */
export function BackToTop({ label }: { label: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const phone = window.matchMedia(PHONE_QUERY);
    let last = window.scrollY;
    let now = false;
    const update = () => {
      const y = window.scrollY;
      now = backToTopShown(y, last, phone.matches, now);
      last = y;
      setShown(now);
    };
    const start = () => {
      now = !phone.matches && window.scrollY >= 350;
      setShown(now);
    };
    start();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <button
      type="button"
      className="back-to-top"
      aria-label={label}
      hidden={!shown}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
    >
      <Icon name="chevron" />
      <span>{label}</span>
    </button>
  );
}

export type MobileNavCopy = { label: string; feed: string; explore: string; create: string; reputation: string; profile: string };

/**
 * The phone's bottom bar (design nav.mobile-nav, shown at 740px and
 * narrower by network.css); a visitor's is GuestMobileNav. Create opens the composer on the feed
 * (?compose=1, the feed's parameter); a visitor's Reputation and Profile
 * open the join prompt.
 */
export function MobileNav({
  copy,
  hrefs,
  ownHandle,
  visitor,
  guest,
}: {
  copy: MobileNavCopy;
  hrefs: { feed: string; explore: string; compose: string; reputation: string; profile: string };
  ownHandle: string | null;
  visitor: boolean;
  /** A visitor's bar (12 Dec 2026): Feed, Explore, Join free (highlighted), Search, Sign in. */
  guest?: { copy: GuestNavCopy; join: string; signIn: string };
}) {
  const pathname = usePathname() ?? "";
  const lit = mobileActive(pathname, ownHandle);
  if (visitor && guest) return <GuestMobileNav copy={guest.copy} hrefs={{ feed: hrefs.feed, explore: hrefs.explore, join: guest.join, signIn: guest.signIn }} lit={lit} />;
  const items: { key: "feed" | "explore" | "create" | "reputation" | "profile"; icon: ShellIconName; href: string; locked: boolean }[] = [
    { key: "feed", icon: "home", href: hrefs.feed, locked: false },
    { key: "explore", icon: "compass", href: hrefs.explore, locked: false },
    { key: "create", icon: "plus", href: hrefs.compose, locked: false },
    { key: "reputation", icon: "award", href: hrefs.reputation, locked: visitor },
    { key: "profile", icon: "user", href: hrefs.profile, locked: visitor },
  ];
  return (
    <nav className="mobile-nav" aria-label={copy.label}>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={lit === item.key ? "active" : undefined}
          aria-current={lit === item.key ? "page" : undefined}
          onClick={(event) => {
            if (!item.locked) return;
            event.preventDefault();
            openNetworkModal("join");
          }}
        >
          <ShellIcon name={item.icon} />
          {copy[item.key]}
        </Link>
      ))}
    </nav>
  );
}

export type GuestNavCopy = { label: string; feed: string; explore: string; join: string; search: string; signIn: string };

/**
 * The visitor's phone bar (Daniel, 12 Dec 2026, with the big join banner
 * gone on phones): Feed, Explore, "Join free" (the highlighted middle,
 * to sign-up), Search (the search modal; the Explore page without script)
 * and Sign in (back to this page after).
 */
function GuestMobileNav({ copy, hrefs, lit }: { copy: GuestNavCopy; hrefs: { feed: string; explore: string; join: string; signIn: string }; lit: string | null }) {
  const current = (key: "feed" | "explore") => (lit === key ? { className: "active", "aria-current": "page" as const } : {});
  return (
    <nav className="mobile-nav guest-mobile-nav" aria-label={copy.label}>
      <Link href={hrefs.feed} {...current("feed")}>
        <ShellIcon name="home" />
        {copy.feed}
      </Link>
      <Link href={hrefs.explore} {...current("explore")}>
        <ShellIcon name="compass" />
        {copy.explore}
      </Link>
      <a href={hrefs.join} className="join">
        <ShellIcon name="plus" />
        {copy.join}
      </a>
      <a
        href={hrefs.explore}
        onClick={(event) => {
          if (openNetworkModal("search")) event.preventDefault();
        }}
      >
        <ShellIcon name="search" />
        {copy.search}
      </a>
      <a href={hrefs.signIn}>
        <ShellIcon name="user" />
        {copy.signIn}
      </a>
    </nav>
  );
}

/** The invitation link and its icon copy button (design .invite-link-row, copy-referral). */
export function InviteLinkRow({ link, label, copyLabel, copiedLabel }: { link: string; label: string; copyLabel: string; copiedLabel: string }) {
  return (
    <div className="invite-link-row">
      <input aria-label={label} value={link} readOnly onClick={(event) => event.currentTarget.select()} />
      <button type="button" className="btn invite-copy" title={copyLabel} aria-label={copyLabel} onClick={() => copyText(link, copiedLabel, label)}>
        <Icon name="copy" />
      </button>
    </div>
  );
}

/** Copies a text and says so; where the clipboard is refused, shows it to copy by hand. */
export async function copyText(text: string, done: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    window.prompt(label, text);
  }
}
