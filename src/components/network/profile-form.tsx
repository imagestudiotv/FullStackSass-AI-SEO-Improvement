"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useSyncExternalStore, useTransition } from "react";

import { setProfileVisibilityAction } from "@/lib/club/actions";
import { ABOUT_MAX, DESCRIPTION_MAX, NAME_MAX } from "@/lib/club/config";
import { saveProfileEditAction } from "@/lib/club/profile-actions";
import type { ProfileEdit } from "@/lib/club/profiles";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { CountryField } from "./country-field";
import { Icon } from "./icon";
import { Modal } from "./modal";

export type ProfileFormCopy = ProfileCopy["edit"] & { handle: string; save: string; saved: string; hide: string; show: string; generic: string };

type Values = Required<Omit<ProfileEdit, "logoUrl">>;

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
  /** After a save, with the (maybe new) handle: the profile modal moves to the new address. */
  onSaved?: (handle: string) => void;
};

/**
 * The design's "Edit your profile" form (profileModal) as a page section:
 * name, handle, category and country (with suggestions), website, public
 * contact email, short description, about and other website links; and
 * the hide/show switch. The logo and cover are changed with the pencils on
 * the public profile.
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
  onSaved,
}: ProfileFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (key: keyof Values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [key]: event.target.value }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        const handle = values.handle.trim().toLowerCase().replace(/^@/, "");
        if (!values.category.trim() || !values.country.trim()) return setMessage({ ok: false, text: copy.errors.required });
        if (!HANDLE_RE.test(handle) || handle.endsWith("-")) return setMessage({ ok: false, text: copy.errors.handle_format });
        start(async () => {
          const result = await saveProfileEditAction(profileId, { ...values, handle }).catch(() => null);
          if (result?.ok) {
            setValues((current) => ({ ...current, handle: result.handle }));
            setMessage({ ok: true, text: copy.saved });
            if (onSaved) onSaved(result.handle);
            else router.refresh();
          } else if (result && !result.ok) {
            const text = (copy.errors as Record<string, string>)[result.error] ?? copy.generic;
            setMessage({ ok: false, text: format(text, { limit: "limit" in result ? (result.limit ?? "") : "" }) });
          } else setMessage({ ok: false, text: copy.generic });
        });
      }}
    >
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
      <Field id="f-links" label={copy.links} hint={copy.linksHint}>
        <textarea id="f-links" value={values.links} onChange={set("links")} maxLength={1000} rows={3} placeholder={copy.linksPh} />
      </Field>
      <p className="muted small">
        <Icon name="edit" className="sm" /> {copy.logoNote}
      </p>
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
 * place. The same form is also a page (/network/profile) for the menu and the dashboard.
 */
export function EditProfileModal({ title, sub, closeLabel, pathTemplate, ...form }: { title: string; sub: string; closeLabel: string; /** The profile address with HANDLE in place of the handle (after a handle change). */ pathTemplate: string; profileId: string; initial: Values; visible: boolean; copy: ProfileFormCopy }) {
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
