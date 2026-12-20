"use client";

import { ArrowLeft, ArrowRight, Check, Crown, Loader2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { joinNetworkAction } from "@/lib/club/registration-actions";
import { format } from "@/lib/i18n/format";
import type { NetworkJoinCopy } from "@/lib/i18n/network-join";

import styles from "./network-join.module.css";

type Method = "card" | "paypal";

/**
 * The Network's own plan step (19 December 2026 ticket): Free or Business
 * Pro, and nothing else - the Grow plans are one quiet link away. Free goes
 * straight on to the profile review. Business Pro opens the Network's
 * checkout (lib/club/pay-actions.ts) and comes back to the same review;
 * until the owner has set its price up the card says "Available soon" and
 * has no button that could be pressed, and the server refuses it too.
 */
export function NetworkJoinStep({
  copy,
  words,
  websiteId,
  businessName,
  freeFeatures,
  proFeatures,
  prices,
  methods,
  websiteHref,
  growHref,
}: {
  copy: NetworkJoinCopy["join"];
  /** The steps' names, "Back" and PayPal's line, as the rest of the flow words them. */
  words: { progressWebsite: string; progressPlan: string; back: string; paypal: string };
  websiteId: string;
  businessName: string;
  freeFeatures: string[];
  proFeatures: string[];
  /** Already written in the reader's language (lib/club/pay-config.ts). */
  prices: { free: string; month: string; year: string; yearPerMonth: string; savePercent: number };
  /** Which ways Business Pro can be paid for now. */
  methods: { month: Record<Method, boolean>; year: Record<Method, boolean> };
  websiteHref: string;
  growHref: string;
}) {
  const router = useRouter();
  const [yearly, setYearly] = useState(false);
  const [pending, setPending] = useState<"free" | Method | null>(null);
  const ways = yearly ? methods.year : methods.month;
  const onSale = methods.month.card || methods.month.paypal || methods.year.card || methods.year.paypal;

  async function join(choice: "free" | "pro", method: Method = "card") {
    setPending(choice === "free" ? "free" : method);
    const result = await joinNetworkAction({ websiteId, choice, yearly, method }).catch(() => ({ ok: false as const, error: "generic" as const }));
    if (!result.ok) {
      setPending(null);
      toast.error(copy.errors[result.error]);
      return;
    }
    if (choice === "free") router.push(result.url);
    else window.location.assign(result.url);
  }

  const spinner = <Loader2 className={styles.spin} aria-hidden="true" />;

  return (
    <div className={styles.page}>
      <nav className={styles.progress} aria-label={copy.title}>
        <Link href={websiteHref}>
          <b>
            <Check aria-hidden="true" />
          </b>
          {words.progressWebsite}
        </Link>
        <i aria-hidden="true" />
        <span aria-current="step">
          <b>2</b>
          {words.progressPlan}
        </span>
      </nav>

      <header className={styles.heading}>
        <h1>{copy.heading}</h1>
        <p>{format(copy.intro, { name: businessName })}</p>
      </header>

      <div className={styles.cards}>
        <section className={styles.card} aria-labelledby="join-free">
          <h2 id="join-free">{copy.freeName}</h2>
          <p className={styles.desc}>{copy.freeDesc}</p>
          <p className={styles.price}>
            <strong>{prices.free}</strong>
          </p>
          <p className={styles.term}>{copy.freeTerm}</p>
          <button type="button" className={styles.free} onClick={() => void join("free")} disabled={pending !== null} data-join="free">
            {pending === "free" ? spinner : null}
            {pending === "free" ? copy.working : copy.chooseFree}
            {pending === "free" ? null : <ArrowRight aria-hidden="true" />}
          </button>
          <Features items={freeFeatures} />
        </section>

        <section className={`${styles.card} ${styles.pro}`} aria-labelledby="join-pro">
          <Image className={styles.mascot} src="/images/network/owl.webp" alt="" width={96} height={96} />
          <h2 id="join-pro">
            <Crown aria-hidden="true" /> Business Pro
          </h2>
          <p className={styles.desc}>{copy.proDesc}</p>
          <div className={styles.period} role="group" aria-label={copy.period}>
            <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
              {copy.month}
            </button>
            <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
              {copy.year} <span>{format(copy.save, { n: prices.savePercent })}</span>
            </button>
          </div>
          <p className={styles.price} aria-live="polite">
            <strong>{yearly ? prices.year : prices.month}</strong>
            <small>{yearly ? copy.perYear : copy.perMonth}</small>
          </p>
          <p className={styles.term}>{yearly ? format(copy.proTermYear, { price: prices.yearPerMonth }) : copy.proTerm}</p>
          {onSale ? (
            <>
              <button type="button" className={styles.buy} onClick={() => void join("pro", ways.card ? "card" : "paypal")} disabled={pending !== null || (!ways.card && !ways.paypal)} data-join="pro">
                {pending === "card" || (pending === "paypal" && !ways.card) ? spinner : null}
                {pending === "card" ? copy.working : copy.choosePro}
              </button>
              {ways.card && ways.paypal ? (
                <button type="button" className={styles.paypal} onClick={() => void join("pro", "paypal")} disabled={pending !== null} data-join="paypal">
                  {pending === "paypal" ? spinner : null}
                  {words.paypal}
                </button>
              ) : null}
            </>
          ) : (
            <div className={styles.soon} data-join="soon">
              <b>{copy.soon}</b>
              <span>{copy.soonNote}</span>
            </div>
          )}
          <Features items={proFeatures} />
        </section>
      </div>

      <p className={styles.grow}>
        {copy.growLead} <Link href={growHref}>{copy.growLink}</Link>
      </p>
      <footer className={styles.foot}>
        <Link href={websiteHref}>
          <ArrowLeft aria-hidden="true" /> {words.back}
        </Link>
        <span>{copy.either}</span>
      </footer>
    </div>
  );
}

function Features({ items }: { items: string[] }) {
  return (
    <ul className={styles.features}>
      {items.map((item) => (
        <li key={item}>
          <Check aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}
