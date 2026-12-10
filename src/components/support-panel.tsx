"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";

import { crispWebsiteId, loadCrispScript, pushToCrisp } from "@/components/live-chat";
import type { SiteFrameWords } from "@/lib/i18n/frame/site-frame";
import { localePath, splitLocale, type Locale } from "@/lib/i18n/config";

import styles from "./support-panel.module.css";

/** On <html> while this button is on the page: Crisp's own bubble stays out of sight (crisp-close.css). */
export const SUPPORT_PANEL_ATTRIBUTE = "data-support-panel";
/** On <html> while Crisp's chatbox, opened from the panel, is in use. */
export const SUPPORT_CHAT_ATTRIBUTE = "data-support-chat";

/**
 * On a phone the button waits below the first screen (client check,
 * 2026-12-10: at 390px it cut off "No credit card required" and the "Improve
 * my website" arrow in the /website-creation and /website-improvements
 * heroes). Up to 740px, the width the Network's own phone bar uses below.
 */
export const SUPPORT_PHONE_MAX_WIDTH = 740;

/**
 * Whether the visitor has scrolled past the first screen, so the button can
 * show on a phone without covering anything in a hero. A page too short to
 * scroll a whole screen counts once it is scrolled to its end (and one that
 * does not scroll at all, at once), so the button is never out of reach.
 */
export function pastFirstScreen({ scrollY, viewportHeight, pageHeight }: { scrollY: number; viewportHeight: number; pageHeight: number }): boolean {
  const maxScroll = Math.max(0, pageHeight - viewportHeight);
  // One pixel of slack: a browser can stop a fraction short of the end.
  return scrollY + 1 >= Math.min(viewportHeight, maxScroll);
}

/** Where the panel's two ways lead: the Growth Copilot tool, and the contact page when there is no live chat. */
export function supportLinks(locale: Locale) {
  return { contact: localePath(locale, "/contact"), copilot: localePath(locale, "/tools/growth-copilot") };
}

/**
 * The RepGet Support button at the bottom right of the public pages, and its
 * panel (client, 2026-12-08, repget-step-34-graphite-backlink.html
 * `rg29-chat-*`): "How can we help?" with "Contact our team" - today's Crisp
 * live chat - and "Try Growth Copilot", the free Copilot tool.
 *
 * Crisp loads as before (components/live-chat.tsx: at the visitor's first
 * interaction, never at page load) but stays hidden: this button stands in for
 * its bubble. "Contact our team" opens the chat; closing the chat hides Crisp
 * again. Without Crisp configured "Contact our team" is a link to /contact.
 *
 * The panel closes on its ×, Escape, a click outside and a new page; focus
 * goes to the × on opening and back to the button on closing (not after a
 * click outside, which has put the pointer elsewhere).
 *
 * On a phone (support-panel.module.css, up to SUPPORT_PHONE_MAX_WIDTH) the
 * button is out of sight until the visitor has scrolled past the first
 * screen (pastFirstScreen), and again back at the top. It stays on the page
 * for keyboards and screen readers: a keyboard's focus shows it, and it is
 * never hidden from the accessibility tree. Open, it stays in sight.
 */
export function SupportPanel({ words }: { words: Record<Locale, SiteFrameWords["support"]> }) {
  const pathname = usePathname();
  const { locale } = splitLocale(pathname);
  const t = words[locale];
  const links = supportLinks(locale);
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const id = useId();
  const panelId = `${id}-panel`;
  // Until the browser has measured: the server's render, and a phone's first screen.
  const [scrolledPast, setScrolledPast] = useState(false);
  const titleId = `${id}-title`;

  // A new page closes it.
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    setOpen(false);
  }

  const show = (next: boolean, focus = true) => {
    setOpen(next);
    if (!focus) return;
    // After the panel is drawn (or hidden).
    requestAnimationFrame(() => (next ? closeButton.current : launcher.current)?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || panel.current?.contains(target) || launcher.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  // Measured once a frame at most while scrolling, on resizing, and on each new page.
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      setScrolledPast(pastFirstScreen({ scrollY: window.scrollY, viewportHeight: window.innerHeight, pageHeight: document.documentElement.scrollHeight }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);

  useEffect(() => {
    document.documentElement.setAttribute(SUPPORT_PANEL_ATTRIBUTE, "");
    return () => {
      document.documentElement.removeAttribute(SUPPORT_PANEL_ATTRIBUTE);
      document.documentElement.removeAttribute(SUPPORT_CHAT_ATTRIBUTE);
    };
  }, []);

  // Crisp, once the visitor closes the chat it opened: out of sight again until "Contact our team".
  useEffect(() => {
    if (!crispWebsiteId()) return;
    pushToCrisp([
      "on",
      "chat:closed",
      () => {
        document.documentElement.removeAttribute(SUPPORT_CHAT_ATTRIBUTE);
        pushToCrisp(["do", "chat:hide"]);
      },
    ]);
    return () => pushToCrisp(["off", "chat:closed"]);
  }, []);

  const openChat = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!crispWebsiteId() || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    document.documentElement.setAttribute(SUPPORT_CHAT_ATTRIBUTE, "");
    loadCrispScript();
    pushToCrisp(["do", "chat:show"]);
    pushToCrisp(["do", "chat:open"]);
    show(false, false);
  };

  if (!t) return null;
  return (
    <>
      <aside ref={panel} id={panelId} className={styles.panel} aria-labelledby={titleId} hidden={!open}>
        <div className={styles.head}>
          <Image src="/images/repget-mark.png" alt="" width={31} height={31} />
          <div>
            <strong id={titleId}>{t.title}</strong>
            <small>{t.subtitle}</small>
          </div>
          <button ref={closeButton} type="button" className={styles.close} aria-label={t.closePanel} onClick={() => show(false)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className={styles.content}>
          <h2 className={styles.heading}>{t.heading}</h2>
          <p>{t.body}</p>
          <a className={`${styles.link} ${styles.primary}`} href={links.contact} onClick={openChat}>
            {t.contact} <span aria-hidden="true">↗</span>
          </a>
          <a className={styles.link} href={links.copilot}>
            {t.copilot} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </aside>
      <button
        ref={launcher}
        type="button"
        className={styles.launcher}
        aria-label={open ? t.close : t.open}
        aria-controls={panelId}
        aria-expanded={open}
        data-first-screen={!scrolledPast && !open ? "" : undefined}
        onClick={() => show(!open)}
      >
        <Image src="/images/repget-mark.png" alt="" width={34} height={34} />
      </button>
    </>
  );
}
