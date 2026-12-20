"use client";

import { ArrowRight, BarChart3, CalendarDays, Check, Clapperboard, Crown, FileText, Flag, Link2, MessageSquareText, MessagesSquare, Search, Share2, Sparkles, Stethoscope, TrendingDown, X, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Locale } from "@/lib/i18n/config";
import type { BenefitKey, ProBenefitsCopy } from "@/lib/i18n/pro-benefits";
import { benefitsAction } from "@/lib/points/actions";
import type { ProBenefitsView } from "@/lib/points/benefits";
import { BENEFITS_EVENT } from "@/lib/points/config";

import styles from "./pro-benefits.module.css";

const ICONS: Record<BenefitKey, LucideIcon> = {
  articles: FileText,
  posts: Share2,
  ideas: Clapperboard,
  ai: Sparkles,
  health: Stethoscope,
  backlinks: Link2,
  calendar: CalendarDays,
  traffic: TrendingDown,
  google: Search,
  copilot: MessageSquareText,
  replies: MessagesSquare,
  impact: BarChart3,
  network: Crown,
};

type Words = Pick<ProBenefitsCopy, "title" | "lead" | "close" | "error" | "retry" | "choose" | "perMonth" | "business" | "grow">;

/**
 * "What Pro gives" (19 December 2026 ticket; docs/points.md): what Grow does
 * on the left, the two choices on the right. Opened by openBenefits() from
 * the points box and the Pro buttons; its facts are read when it opens
 * (lib/points/benefits.ts), so prices and states are the ones of now. Focus
 * stays inside and goes back to the button that opened it; on a phone it is
 * a sheet from the bottom.
 */
export function ProBenefits({ copy, locale }: { copy: Words; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<ProBenefitsView | null>(null);
  const [failed, setFailed] = useState(false);
  const back = useRef<HTMLElement | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    benefitsAction(locale).then(
      (next) => (next ? setView(next) : setFailed(true)),
      () => setFailed(true),
    );
  }, [locale]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
      load();
    };
    window.addEventListener(BENEFITS_EVENT, onOpen);
    return () => window.removeEventListener(BENEFITS_EVENT, onOpen);
  }, [load]);

  const close = () => setOpen(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.popup}
          data-pro-benefits
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (!back.current?.isConnected) return;
            event.preventDefault();
            back.current.focus();
          }}
        >
          <div className={styles.scroll}>
            <section className={styles.story}>
              <header>
                <div>
                  <Dialog.Title className={styles.title}>{copy.title}</Dialog.Title>
                  <p>{copy.lead}</p>
                </div>
                <Image src="/images/network/gecko.webp" alt="" width={92} height={92} />
              </header>
              {view ? (
                <ul className={styles.lines}>
                  {view.lines.map((line) => {
                    const Icon = ICONS[line.key];
                    return (
                      <li key={line.key} data-benefit={line.key}>
                        <Icon aria-hidden="true" />
                        <div>
                          <b>{line.title}</b>
                          <span>{line.text}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : failed ? (
                <div className={styles.failed} role="alert">
                  <p>{copy.error}</p>
                  <button type="button" className={styles.second} onClick={load}>
                    {copy.retry}
                  </button>
                </div>
              ) : (
                <div className={styles.waiting} aria-busy="true">
                  {Array.from({ length: 10 }, (_, index) => (
                    <i key={index} />
                  ))}
                </div>
              )}
            </section>

            <section className={styles.choices} aria-label={copy.choose}>
              <h3 className={styles.choose}>{copy.choose}</h3>
              {view?.grow ? (
                <article className={styles.grow} data-choice="grow">
                  <h4>{view.grow.name}</h4>
                  <p className={styles.price}>
                    <strong>{view.grow.price}</strong> {copy.perMonth}
                  </p>
                  <p>{copy.grow.body}</p>
                  {view.grow.note ? <p className={styles.state}>{view.grow.note}</p> : null}
                  <Link href={view.grow.href} className={styles.main} onClick={close} data-choose="grow">
                    {view.grow.state === "paid" ? copy.grow.manage : copy.grow.start}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                  {view.grow.state === "open" ? (
                    <div className={styles.free}>
                      <Flag aria-hidden="true" />
                      <div>
                        <b>{copy.grow.free}</b>
                        <span>{view.grow.free}</span>
                        <Link href="/earn-credits#points" onClick={close} data-choose="points">
                          {copy.grow.points}
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </article>
              ) : null}
              {view ? (
                <article className={styles.business} data-choice="business">
                  <h4>
                    <Crown aria-hidden="true" /> Business Pro
                  </h4>
                  <p className={styles.price}>
                    <strong>{view.business.month}</strong> {copy.perMonth} <small>{view.business.orYear}</small>
                  </p>
                  <p>{copy.business.body}</p>
                  <ul>
                    {view.business.points.map((point) => (
                      <li key={point}>
                        <Check aria-hidden="true" /> {point}
                      </li>
                    ))}
                  </ul>
                  {view.business.state === "active" ? <p className={styles.state}>{copy.business.active}</p> : null}
                  {view.business.state === "soon" ? (
                    <p className={styles.soon} data-choose="soon">
                      {copy.business.soon}
                    </p>
                  ) : (
                    <Link href={view.business.href} className={styles.second} onClick={close} data-choose="business">
                      {view.business.state === "active" ? copy.business.manage : copy.business.open}
                    </Link>
                  )}
                </article>
              ) : failed ? null : (
                <div className={styles.waiting}>
                  <i />
                  <i />
                </div>
              )}
            </section>
          </div>
          <Dialog.Close className={styles.close} aria-label={copy.close}>
            <X aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
