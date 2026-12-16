"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useSyncExternalStore, useTransition, type ClipboardEvent } from "react";

import { setProfileVisibilityAction } from "@/lib/club/actions";
import { ABOUT_MAX, DESCRIPTION_MAX, NAME_MAX } from "@/lib/club/config";
import { WORLDWIDE } from "@/lib/club/countries";
import { OPEN_TO_KEYS, type OpenToKey } from "@/lib/club/post-kinds";
import { saveProfileEditAction } from "@/lib/club/profile-actions";
import type { ProfileEdit } from "@/lib/club/profiles";
import { LINK_LABEL_MAX, pageNameFromUrl, PROFILE_LINK_LIMIT, safeUrl, SOCIAL_PLATFORMS, socialKeyFor, splitPastedUrls, type ProfileLink, type Socials } from "@/lib/club/socials";
import { DEC12_NETWORK_COPY, type Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { CountryField } from "./country-field";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { ProfileImagesEditor, type ProfileImagesState } from "./profile-crop";

import "./profile-open-to.css";

export type ProfileFormCopy = ProfileCopy["edit"] & { handle: string; save: string; saved: string; hide: string; show: string; generic: string };

type Values = Required<Omit<ProfileEdit, "logoUrl" | "links" | "socials" | "openTo">>;

/** "Open to" (16 Dec 2026): what is saved, and its words in the page's language. */
export type ProfileOpenTo = { values: OpenToKey[]; label: string; hint: string; options: Record<OpenToKey, string> };

/** One "Additional website pages" row; `auto` while its name is still the one made from the address. */
type PageRow = { key: number; label: string; url: string; auto: boolean };

let rowKey = 0;
const pageRow = (label: string, url: string, auto: boolean): PageRow => ({ key: ++rowKey, label, url, auto });

/** The name a typed or pasted address gets while the member has not written one. */
function autoName(url: string): string {
  const clean = safeUrl(url);
  return clean ? pageNameFromUrl(clean).slice(0, LINK_LABEL_MAX) : "";
}

const HANDLE_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

type ProfileFormProps = {
  profileId: string;
  initial: Values;
  visible: boolean;
  copy: ProfileFormCopy;
  /** "Additional website pages" and "Social network links" as saved (12 Dec 2026). */
  links?: ProfileLink[];
  socials?: Socials;
  /** Network Pro: 8 links instead of 4 (the website counted). */
  pro?: boolean;
  /** The logo and cover with the reframe editor (Edit my profile, 12 Dec 2026); without it the pencils on the public profile change them. */
  images?: ProfileImagesState | null;
  /** Without it the form has no "Open to" and a save leaves it as it is. */
  openTo?: ProfileOpenTo | null;
  /** The 12 Dec words in the page's language. */
  extra?: Dec12NetworkCopy;
  /** After a save, with the (maybe new) handle: the profile modal moves to the new address. */
  onSaved?: (handle: string) => void;
};

/**
 * The design's "Edit your profile" form (profileModal) as a page section:
 * the logo and cover with the reframe editor (on /network/profile, 12 Dec
 * 2026), name, handle, category and country (with suggestions), website,
 * public contact email, short description, about, what it is open to (16
 * Dec 2026; matching and the search read it), and two tabs - the
 * additional website pages (a name and an address per row; pasted
 * addresses, one or many, are named from their path) and the social network
 * links; and the hide/show switch.
 *
 * The fields live in state seeded from `initial`, so the form is keyed by
 * its profile: an owner of several profiles switching between them on
 * /network/profile?id= (a client navigation that keeps the component) gets
 * a fresh form with that profile's values, and Save can never send one
 * profile's fields to another (8 Dec: Image Studio showed RepGet's values).
 */
export function ProfileForm(props: ProfileFormProps) {
  return <ProfileFields key={props.profileId} {...props} />;
}

function ProfileFields({
  profileId,
  initial,
  visible,
  copy,
  links = [],
  socials = {},
  pro = false,
  images = null,
  openTo = null,
  extra = DEC12_NETWORK_COPY.en,
  onSaved,
}: ProfileFormProps) {
  const router = useRouter();
  // No country yet = Worldwide, as the public page shows it: the empty required field blocked "Save profile" silently (15 Dec 2026).
  const [values, setValues] = useState<Values>(() => ({ ...initial, country: initial.country.trim() || WORLDWIDE }));
  const [pages, setPages] = useState<PageRow[]>(() => (links.length ? links.map((link) => pageRow(link.label, link.url, false)) : [pageRow("", "", true)]));
  const [social, setSocial] = useState<Record<string, string>>(() => Object.fromEntries(SOCIAL_PLATFORMS.map((platform) => [platform.key, socials[platform.key] ?? ""])));
  const [open, setOpen] = useState<OpenToKey[]>(openTo?.values ?? []);
  const [tab, setTab] = useState<"pages" | "socials">("pages");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (key: keyof Values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const l = extra.links;
  const limit = pro ? PROFILE_LINK_LIMIT.pro : PROFILE_LINK_LIMIT.free;
  const filled = pages.filter((row) => row.url.trim()).length;
  const left = Math.max(0, limit - (values.websiteUrl.trim() ? 1 : 0) - filled);
  const full = left === 0;
  const updatePage = (key: number, change: Partial<PageRow>) =>
    setPages((rows) =>
      rows.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...change };
        // The name follows the address until the member writes their own.
        if (change.url !== undefined && next.auto) next.label = autoName(next.url);
        if (change.label !== undefined) next.auto = change.label.trim() === "";
        return next;
      }),
    );
  // Several addresses pasted into one row become one row each (Daniel pasted a list of 4).
  const pasteUrls = (key: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    const urls = splitPastedUrls(event.clipboardData.getData("text"));
    if (urls.length < 2) return;
    event.preventDefault();
    setPages((rows) => {
      const index = rows.findIndex((row) => row.key === key);
      const added = urls.map((url) => pageRow(autoName(url), url, true));
      const kept = rows.filter((row, i) => i !== index || row.url.trim() || row.label.trim());
      const at = kept.length < rows.length ? index : index + 1;
      return [...kept.slice(0, at), ...added, ...kept.slice(at)];
    });
  };
  const socialProblem = SOCIAL_PLATFORMS.find((platform) => {
    const value = social[platform.key]?.trim();
    if (!value) return false;
    const url = safeUrl(value);
    return !url || socialKeyFor(url) !== platform.key;
  });
  return (
    <form
      // The checks below (and the server's) say what is wrong in words; the browser's own required/url checks blocked
      // Save without a visible word when the field was out of view or on the hidden Social networks tab (15 Dec 2026).
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        const form = event.currentTarget;
        const focus = (id: string) => form.querySelector<HTMLElement>(`#${id}`)?.focus();
        const handle = values.handle.trim().toLowerCase().replace(/^@/, "");
        if (values.businessName.trim().length < 2) {
          focus("f-name");
          return setMessage({ ok: false, text: copy.errors.name });
        }
        if (!values.category.trim() || !values.country.trim()) {
          focus(values.category.trim() ? "f-country" : "f-category");
          return setMessage({ ok: false, text: copy.errors.required });
        }
        if (!HANDLE_RE.test(handle) || handle.endsWith("-")) {
          focus("f-handle");
          return setMessage({ ok: false, text: copy.errors.handle_format });
        }
        if (!values.description.trim()) {
          focus("f-tagline");
          return setMessage({ ok: false, text: copy.errors.description });
        }
        const badPage = pages.findIndex((row) => row.url.trim() && !safeUrl(row.url));
        if (badPage >= 0) {
          setTab("pages");
          return setMessage({ ok: false, text: format(l.badUrl, { n: badPage + 1 }) });
        }
        if (socialProblem) {
          setTab("socials");
          return setMessage({ ok: false, text: format(l.socialInvalid, { label: socialProblem.label }) });
        }
        const sentLinks = pages.filter((row) => row.url.trim() || row.label.trim()).map((row) => ({ label: row.label.trim(), url: row.url.trim() }));
        start(async () => {
          const result = await saveProfileEditAction(profileId, { ...values, handle, links: sentLinks, socials: social, ...(openTo ? { openTo: open } : {}) }).catch(() => null);
          if (result?.ok) {
            setValues((current) => ({ ...current, handle: result.handle }));
            setMessage({ ok: true, text: copy.saved });
            if (onSaved) onSaved(result.handle);
            else router.refresh();
          } else if (result && !result.ok) {
            if (result.error === "links_url") {
              setTab("pages");
              return setMessage({ ok: false, text: format(l.badUrl, { n: ("index" in result ? (result.index ?? 0) : 0) + 1 }) });
            }
            if (result.error === "socials") {
              const label = SOCIAL_PLATFORMS.find((platform) => "key" in result && platform.key === result.key)?.label ?? "";
              setTab("socials");
              return setMessage({ ok: false, text: format(l.socialInvalid, { label }) });
            }
            if (result.error === "links_limit") return setMessage({ ok: false, text: format(l.limitReached, { limit: "limit" in result ? (result.limit ?? limit) : limit }) });
            const text = (copy.errors as Record<string, string>)[result.error] ?? copy.generic;
            setMessage({ ok: false, text: format(text, { limit: "limit" in result ? (result.limit ?? "") : "" }) });
          } else setMessage({ ok: false, text: copy.generic });
        });
      }}
    >
      {images ? <ProfileImagesEditor profileId={profileId} state={images} copy={extra.images} /> : null}
      <Field id="f-name" label={`${copy.name} *`}>
        <input id="f-name" value={values.businessName} onChange={set("businessName")} required maxLength={NAME_MAX} placeholder={copy.namePh} />
      </Field>
      <Field id="f-handle" label={`${copy.handle} *`} hint={format(copy.handleHint, { handle: values.handle || copy.handlePh })}>
        <input id="f-handle" value={values.handle} onChange={set("handle")} required maxLength={40} pattern="[a-z0-9][a-z0-9\-]{1,39}" placeholder={copy.handlePh} />
      </Field>
      <div className="fieldrow">
        <Field id="f-category" label={`${copy.category} *`}>
          <input id="f-category" value={values.category} onChange={set("category")} required maxLength={60} placeholder={copy.categoryPh} />
        </Field>
        <CountryField value={values.country} onChange={(country) => setValues((current) => ({ ...current, country }))} label={copy.country} placeholder={copy.countryPh} />
      </div>
      <Field id="f-website" label={copy.website}>
        <input id="f-website" value={values.websiteUrl} onChange={set("websiteUrl")} maxLength={300} placeholder={copy.websitePh} />
      </Field>
      <Field id="f-email" label={copy.publicEmail} hint={copy.publicEmailHint}>
        <input id="f-email" type="email" value={values.email} onChange={set("email")} maxLength={254} placeholder={copy.emailPh} />
      </Field>
      <Field id="f-tagline" label={`${copy.tagline} *`}>
        <input id="f-tagline" value={values.description} onChange={set("description")} required maxLength={DESCRIPTION_MAX} placeholder={copy.taglinePh} />
      </Field>
      <Field id="f-about" label={copy.about}>
        <textarea id="f-about" value={values.about} onChange={set("about")} maxLength={ABOUT_MAX} rows={6} placeholder={copy.aboutPh} />
      </Field>
      {openTo ? (
        <fieldset className="n17-open-to">
          <legend>{openTo.label}</legend>
          <div>
            {OPEN_TO_KEYS.map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={open.includes(key)}
                  onChange={(event) => {
                    const on = event.target.checked;
                    setOpen((current) => (on ? [...current, key] : current.filter((item) => item !== key)));
                  }}
                />
                <span>{openTo.options[key]}</span>
              </label>
            ))}
          </div>
          <span className="hint">{openTo.hint}</span>
        </fieldset>
      ) : null}
      <div className="rgn-link-tabs" role="tablist" aria-label={copy.links}>
        <button type="button" role="tab" id={`${profileId}-tab-pages`} aria-controls={`${profileId}-panel-pages`} aria-selected={tab === "pages"} className={tab === "pages" ? "active" : undefined} onClick={() => setTab("pages")}>
          {l.tabPages}
        </button>
        <button type="button" role="tab" id={`${profileId}-tab-socials`} aria-controls={`${profileId}-panel-socials`} aria-selected={tab === "socials"} className={tab === "socials" ? "active" : undefined} onClick={() => setTab("socials")}>
          {l.tabSocials}
        </button>
      </div>
      <section className="rgn-link-panel" role="tabpanel" id={`${profileId}-panel-pages`} aria-labelledby={`${profileId}-tab-pages`} hidden={tab !== "pages"}>
        <h4>{l.pagesTitle}</h4>
        <p className="hint">{l.pagesHint}</p>
        <ol className="rgn-page-rows">
          {pages.map((row, index) => (
            <li className="rgn-page-row" key={row.key}>
              <input
                aria-label={`${l.pageName} ${index + 1}`}
                value={row.label}
                maxLength={LINK_LABEL_MAX}
                placeholder={l.pageNamePh}
                onChange={(event) => updatePage(row.key, { label: event.target.value })}
              />
              <input
                aria-label={`${l.pageUrl} ${index + 1}`}
                value={row.url}
                maxLength={500}
                inputMode="url"
                autoComplete="url"
                placeholder={l.pageUrlPh}
                onChange={(event) => updatePage(row.key, { url: event.target.value })}
                onPaste={pasteUrls(row.key)}
              />
              <button type="button" className="btn ghost sm rgn-page-remove" aria-label={`${l.remove} (${index + 1})`} title={l.remove} onClick={() => setPages((rows) => (rows.length > 1 ? rows.filter((item) => item.key !== row.key) : [pageRow("", "", true)]))}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ol>
        <div className="row between flexwrap rgn-page-foot">
          <button type="button" className="btn sm" disabled={full} onClick={() => setPages((rows) => [...rows, pageRow("", "", true)])}>
            <Icon name="plus" /> {l.add}
          </button>
          <span className={`hint ${full ? "rgn-limit-full" : ""}`.trim()} role="status">
            {full ? format(l.limitReached, { limit }) : format(l.limitNote, { free: PROFILE_LINK_LIMIT.free, pro: PROFILE_LINK_LIMIT.pro, left })}
          </span>
        </div>
      </section>
      <section className="rgn-link-panel" role="tabpanel" id={`${profileId}-panel-socials`} aria-labelledby={`${profileId}-tab-socials`} hidden={tab !== "socials"}>
        <h4>{l.socialsTitle}</h4>
        <p className="hint">{l.socialsHint}</p>
        <div className="fieldrow">
          {SOCIAL_PLATFORMS.map((platform) => (
            <div className="field" key={platform.key}>
              <label htmlFor={`${profileId}-social-${platform.key}`}>{platform.label}</label>
              <input
                id={`${profileId}-social-${platform.key}`}
                type="url"
                inputMode="url"
                maxLength={500}
                value={social[platform.key] ?? ""}
                placeholder={`https://${platform.domains[0]}/yourprofile`}
                aria-invalid={socialProblem?.key === platform.key || undefined}
                onChange={(event) => setSocial((current) => ({ ...current, [platform.key]: event.target.value }))}
              />
            </div>
          ))}
        </div>
      </section>
      {images ? null : (
        <p className="muted small">
          <Icon name="edit" className="sm" /> {copy.logoNote}
        </p>
      )}
      {message ? (
        <p className={message.ok ? "rgn-ok" : "rgn-error"} role="status">
          {message.text}
        </p>
      ) : null}
      <div className="form-footer">
        <VisibilityButton profileId={profileId} visible={visible} copy={copy} />
        <button type="submit" className="btn primary" disabled={pending}>
          <Icon name="check" /> {copy.save}
        </button>
      </div>
    </form>
  );
}

function VisibilityButton({ profileId, visible, copy }: { profileId: string; visible: boolean; copy: ProfileFormCopy }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setProfileVisibilityAction(profileId, !visible);
          if (result.ok) router.refresh();
        })
      }
    >
      <Icon name={visible ? "hide" : "eye"} /> {visible ? copy.hide : copy.show}
    </button>
  );
}

/** Where links that open the profile modal point (the owner's Edit profile buttons on /@handle; profile-page.tsx). */
const EDIT_PROFILE_HASH = "#edit-profile";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * The design's "Edit your profile" modal (profileModal, "Update your public presence.") on the
 * owner's public profile: every Edit profile link there points to #edit-profile, which opens it in
 * place, ready to edit - the logo and cover too (`images`, 16 Dec 2026: it only named the pencils).
 * The same form is also a page (/network/profile) for the menu and the dashboard.
 */
export function EditProfileModal({
  title,
  sub,
  closeLabel,
  pathTemplate,
  ...form
}: { title: string; sub: string; closeLabel: string; /** The profile address with HANDLE in place of the handle (after a handle change). */ pathTemplate: string } & Omit<ProfileFormProps, "onSaved">) {
  const router = useRouter();
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const close = useCallback(() => {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);
  if (hash !== EDIT_PROFILE_HASH) return null;
  return (
    <Modal title={title} sub={sub} size="wide" closeLabel={closeLabel} onClose={close}>
      <ProfileForm
        {...form}
        onSaved={(handle) => {
          if (handle !== form.initial.handle) window.location.assign(pathTemplate.replace("HANDLE", handle));
          else router.refresh();
        }}
      />
    </Modal>
  );
}
