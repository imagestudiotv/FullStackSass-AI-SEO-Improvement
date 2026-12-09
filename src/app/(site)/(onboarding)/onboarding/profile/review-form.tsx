"use client";

/*
  eslint-disable @next/next/no-img-element --
  The picture is the website's favicon on the customer's own domain, or an
  upload in our bucket: next/image cannot list the first ahead of time.
*/

import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  CircleCheck,
  Globe,
  Loader2,
  MessageCircle,
  Network,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

import { publishReviewedProfileAction } from "@/lib/club/funnel-actions";
import { uploadProfileImageAction } from "@/lib/club/profile-actions";
import { format } from "@/lib/i18n/format";
import type { NetworkFunnelCopy } from "@/lib/i18n/network-funnel";

import styles from "./review.module.css";

export type ReviewValues = {
  businessName: string;
  handle: string;
  websiteUrl: string;
  category: string;
  description: string;
  email: string;
};

const FREE_ICONS = [Globe, MessageCircle, Award, Users];
const BUSINESS_ICONS = [Globe, MessageCircle, BarChart3, Sparkles];
const ORBIT_ICONS = [Globe, Users, Award, BarChart3];
const ORBIT_CLASSES = [styles.orbitA, styles.orbitB, styles.orbitC, styles.orbitD];

/**
 * "Review your profile" (client's design, 2026-12-08): what the analysis
 * filled in from the website - picture, name, handle, website, category,
 * short description, and the public email for a Business profile - to check
 * and publish. The profile is already listed (no approval wait, client); this
 * is the owner's chance to correct it, then on to the Network.
 */
export function ReviewForm({
  copy,
  profileId,
  initial,
  logoUrl: initialLogo,
  coverUrl,
  logoFromSite,
  retrieved,
  business,
  planName,
  messages,
  backHref,
  maxDescription,
  maxName,
}: {
  copy: NetworkFunnelCopy["review"];
  profileId: string;
  initial: ReviewValues;
  /** The picture to publish: the profile's, else the website's favicon. */
  logoUrl: string | null;
  /** The website's og:image, kept as the cover when the profile has none. */
  coverUrl: string | null;
  logoFromSite: boolean;
  /** The analysis has read the website (else the details are what is known so far). */
  retrieved: boolean;
  /** A Business profile (paid plan): the card says so and the public email is offered. */
  business: boolean;
  planName: string;
  /** Messages a day for this profile (lib/club/config.ts MESSAGES_PER_DAY). */
  messages: number;
  backHref: string;
  maxDescription: number;
  maxName: number;
}) {
  const [values, setValues] = useState(initial);
  const [logo, setLogo] = useState(initialLogo);
  const [logoSource, setLogoSource] = useState<"site" | "upload" | "none">(initialLogo ? (logoFromSite ? "site" : "upload") : "none");
  const [broken, setBroken] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const set = (key: keyof ReviewValues) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));

  async function upload(chosen: File | undefined) {
    if (!chosen) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(chosen.type) || chosen.size > 5 * 1024 * 1024) {
      setError(copy.errors.image);
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.set("profileId", profileId);
    form.set("kind", "logo");
    form.set("file", chosen);
    const result = await uploadProfileImageAction(form).catch(() => null);
    setUploading(false);
    if (!result?.ok) {
      setError(copy.errors.image);
      return;
    }
    setError(null);
    setBroken(false);
    setLogo(result.url);
    setLogoSource("upload");
  }

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPublishing(true);
    setError(null);
    const result = await publishReviewedProfileAction(profileId, {
      businessName: values.businessName,
      handle: values.handle,
      websiteUrl: values.websiteUrl,
      category: values.category,
      description: values.description,
      ...(business ? { email: values.email } : {}),
      logoUrl: logo && !broken ? logo : "",
      ...(coverUrl ? { coverUrl } : {}),
    }).catch(() => null);
    if (result?.ok) {
      window.location.assign(result.next);
      return;
    }
    setPublishing(false);
    const code = result && !result.ok ? result.error : null;
    setError(
      code === "name"
        ? copy.errors.name
        : code === "handle"
          ? copy.errors.handle
          : code === "handle_taken"
            ? copy.errors.handleTaken
            : code === "website"
              ? copy.errors.website
              : code === "website_changed"
                ? copy.errors.websiteChanged
                : code === "email"
                  ? copy.errors.email
                  : code === "logo"
                    ? copy.errors.image
                    : copy.errors.generic,
    );
  }

  const initials =
    values.businessName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase() || "N";
  const card = copy.card;
  const items = business ? card.business4 : card.free4;
  const icons = business ? BUSINESS_ICONS : FREE_ICONS;

  return (
    <div className={styles.main}>
      <section className={styles.left}>
        <p className={styles.steps}>{copy.kicker}</p>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.intro}>{copy.intro}</p>

        <div className={styles.status}>
          <CircleCheck aria-hidden="true" />
          <div>
            <b>{retrieved ? copy.retrievedTitle : copy.pendingTitle}</b>
            <small>{retrieved ? copy.retrievedNote : copy.pendingNote}</small>
          </div>
        </div>

        <form className={styles.form} onSubmit={publish}>
          <div className={styles.identity}>
            <div className={styles.avatar}>{logo && !broken ? <img src={logo} alt="" onError={() => setBroken(true)} /> : initials}</div>
            <div className={styles.identityCopy}>
              <b>{copy.image}</b>
              <small>{logo && !broken ? (logoSource === "upload" ? copy.imageUploaded : copy.imageFromSite) : copy.imageNone}</small>
              <button type="button" className={styles.upload} onClick={() => file.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                {uploading ? copy.uploading : copy.changeImage}
              </button>
              <input
                ref={file}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                onChange={(event) => void upload(event.target.files?.[0])}
              />
            </div>
          </div>

          <Field id="review-name" label={copy.name}>
            <input id="review-name" value={values.businessName} onChange={set("businessName")} maxLength={maxName} required />
          </Field>
          <Field id="review-handle" label={copy.handle}>
            <div className={styles.handle}>
              <span>repget.com/@</span>
              <input
                id="review-handle"
                value={values.handle}
                onChange={(event) => setValues((current) => ({ ...current, handle: event.target.value.toLowerCase() }))}
                pattern="[a-z0-9][a-z0-9-]{0,38}[a-z0-9]"
                maxLength={40}
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>
          </Field>
          <Field id="review-website" label={copy.website}>
            <input id="review-website" value={values.websiteUrl} onChange={set("websiteUrl")} inputMode="url" required />
          </Field>
          <Field id="review-category" label={copy.category}>
            <input id="review-category" value={values.category} onChange={set("category")} placeholder={copy.categoryPh} maxLength={60} />
          </Field>
          <Field id="review-description" label={copy.description}>
            <textarea
              id="review-description"
              value={values.description}
              onChange={set("description")}
              rows={2}
              maxLength={maxDescription}
              placeholder={copy.descriptionPh}
            />
          </Field>
          {/* A public email is a Business profile's (as on the profile page today). */}
          {business ? (
            <Field
              id="review-email"
              label={
                <>
                  {copy.email} <small>{copy.optional}</small>
                </>
              }
            >
              <input id="review-email" type="email" value={values.email} onChange={set("email")} placeholder={copy.emailPh} maxLength={254} />
            </Field>
          ) : null}

          <p className={styles.note}>{copy.note}</p>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button className={styles.publish} type="submit" disabled={publishing || uploading}>
            {publishing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {publishing ? copy.publishing : copy.publish}
            {publishing ? null : <ArrowRight aria-hidden="true" />}
          </button>
          <Link className={styles.back} href={backHref}>
            <ArrowLeft aria-hidden="true" /> {copy.back}
          </Link>
        </form>
      </section>

      <aside className={styles.preview} aria-labelledby="activation-heading">
        <div className={`${styles.card} ${business ? styles.business : ""}`}>
          <div className={styles.cardTop}>
            <span className={styles.wordmark}>
              <Network aria-hidden="true" /> {card.wordmark}
            </span>
            <span className={styles.tier}>{business ? card.business : card.free}</span>
          </div>
          <div className={styles.cardHead}>
            <h2 id="activation-heading">
              {card.headingLead}
              <em>{card.headingAccent}</em>
            </h2>
            <p>{business ? format(card.introBusiness, { plan: planName }) : card.introFree}</p>
          </div>
          <div className={styles.art} aria-hidden="true">
            <svg viewBox="0 0 530 240" fill="none">
              <defs>
                <radialGradient id="review-warm-glow">
                  <stop stopColor="#ff8a3d" stopOpacity=".19" />
                  <stop offset="1" stopColor="#ff8a3d" stopOpacity="0" />
                </radialGradient>
              </defs>
              <ellipse cx="265" cy="124" rx="240" ry="116" fill="url(#review-warm-glow)" />
              <ellipse cx="265" cy="122" rx="207" ry="76" transform="rotate(-10 265 122)" stroke="#d87541" strokeOpacity=".29" />
              <ellipse cx="265" cy="122" rx="194" ry="69" transform="rotate(15 265 122)" stroke="#e98c57" strokeOpacity=".25" />
              <ellipse cx="265" cy="122" rx="102" ry="102" stroke="#e98c57" strokeOpacity=".22" strokeDasharray="3 6" />
              <ellipse cx="265" cy="122" rx="69" ry="69" stroke="#e98c57" strokeOpacity=".30" />
              <path d="M98 68 265 122 432 71M265 122 132 185M265 122 408 188" stroke="#ef975f" strokeOpacity=".5" strokeDasharray="3 5" />
              <g fill="#fcb183">
                <circle cx="98" cy="68" r="3" />
                <circle cx="432" cy="71" r="3" />
                <circle cx="132" cy="185" r="3" />
                <circle cx="408" cy="188" r="3" />
                <circle cx="265" cy="20" r="3" />
                <circle cx="265" cy="224" r="3" />
                <circle cx="66" cy="145" r="2" />
                <circle cx="469" cy="105" r="2" />
              </g>
              <path d="M356 25q0 12 12 12-12 0-12 12 0-12-12-12 12 0 12-12Z" fill="#ffb687" />
            </svg>
            <div className={styles.center}>
              <Network aria-hidden="true" />
            </div>
            {card.orbit.map((label, index) => {
              const Icon = ORBIT_ICONS[index];
              return (
                <span key={label} className={`${styles.orbit} ${ORBIT_CLASSES[index]}`}>
                  <Icon aria-hidden="true" /> {label}
                </span>
              );
            })}
          </div>
          <div className={styles.divider} />
          <div className={styles.benefitHeading}>
            <strong>{business ? card.benefitsBusiness : card.benefitsFree}</strong>
            <span>{format(card.included, { plan: planName })}</span>
          </div>
          <ul className={styles.benefits}>
            {items.map((item, index) => {
              const Icon = icons[index];
              return (
                <li key={item.title} className={styles.benefit}>
                  <span>
                    <Icon aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{format(item.title, { n: messages })}</strong>
                    <small>{item.text}</small>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className={styles.cardFoot}>
            <CircleCheck aria-hidden="true" />
            <div>
              <strong>{card.footTitle}</strong>
              <p>{card.footText}</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}
