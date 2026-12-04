"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveProfileAction, setProfileVisibilityAction } from "@/lib/club/actions";
import { ABOUT_MAX, DESCRIPTION_MAX, NAME_MAX } from "@/lib/club/config";
import type { ProfileEdit } from "@/lib/club/profiles";

import { Icon } from "./icon";

export type ProfileFormCopy = {
  name: string;
  handle: string;
  handleHint: string;
  category: string;
  country: string;
  website: string;
  logo: string;
  logoHint: string;
  tagline: string;
  about: string;
  save: string;
  saved: string;
  hide: string;
  show: string;
  errors: Record<string, string>;
};

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/** The design's "Edit your profile" form (profileModal), as a page section, and the hide/show switch. */
export function ProfileForm({ profileId, initial, visible, copy }: { profileId: string; initial: ProfileEdit; visible: boolean; copy: ProfileFormCopy }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (key: keyof ProfileEdit) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [key]: event.target.value }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        start(async () => {
          const result = await saveProfileAction(profileId, values);
          if (result.ok) {
            setValues((current) => ({ ...current, handle: result.handle }));
            setMessage({ ok: true, text: copy.saved });
            router.refresh();
          } else setMessage({ ok: false, text: copy.errors[result.error] ?? copy.errors.generic });
        });
      }}
    >
      <Field id="f-name" label={`${copy.name} *`}>
        <input id="f-name" value={values.businessName} onChange={set("businessName")} required maxLength={NAME_MAX} />
      </Field>
      <Field id="f-handle" label={`${copy.handle} *`} hint={copy.handleHint.replace("{handle}", values.handle || "…")}>
        <input id="f-handle" value={values.handle} onChange={set("handle")} required maxLength={40} pattern="[a-z0-9-]{2,40}" />
      </Field>
      <div className="fieldrow">
        <Field id="f-category" label={copy.category}>
          <input id="f-category" value={values.category} onChange={set("category")} maxLength={60} />
        </Field>
        <Field id="f-country" label={copy.country}>
          <input id="f-country" value={values.country} onChange={set("country")} maxLength={60} />
        </Field>
      </div>
      <Field id="f-website" label={copy.website}>
        <input id="f-website" value={values.websiteUrl} onChange={set("websiteUrl")} maxLength={300} placeholder="https://" />
      </Field>
      <Field id="f-logo" label={copy.logo} hint={copy.logoHint}>
        <input id="f-logo" value={values.logoUrl} onChange={set("logoUrl")} maxLength={500} placeholder="https://" />
      </Field>
      <Field id="f-tagline" label={copy.tagline}>
        <input id="f-tagline" value={values.description} onChange={set("description")} maxLength={DESCRIPTION_MAX} />
      </Field>
      <Field id="f-about" label={copy.about}>
        <textarea id="f-about" value={values.about} onChange={set("about")} maxLength={ABOUT_MAX} rows={6} />
      </Field>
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
