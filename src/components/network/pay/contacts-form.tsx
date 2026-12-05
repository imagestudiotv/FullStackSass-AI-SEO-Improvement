"use client";

import { useState, useTransition } from "react";

import { saveContactsAction } from "@/lib/club/pay-actions";
import type { NetworkPayCopy } from "@/lib/i18n/network-pay";

/** Pro's additional contact options (lib/club/showcase.ts saveContacts). */
export function ContactsForm({
  profileId,
  initial,
  copy,
  generic,
}: {
  profileId: string;
  initial: { email: string; phone: string; contactUrl: string; bookingUrl: string };
  copy: NetworkPayCopy["pro"];
  generic: string;
}) {
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (key: keyof typeof values, label: string, type = "text") => (
    <div className="field">
      <label htmlFor={`contact-${key}`}>{label}</label>
      <input id={`contact-${key}`} type={type} value={values[key]} maxLength={500} onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
    </div>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await saveContactsAction({ profileId, ...values });
          if (result.ok) setMessage({ ok: true, text: copy.saved });
          else setMessage({ ok: false, text: (copy.contactErrors as Record<string, string>)[result.error] ?? generic });
        });
      }}
    >
      <p className="muted small" style={{ marginBottom: 12 }}>
        {copy.contactHint}
      </p>
      <div className="fieldrow">
        {field("email", copy.contactEmail, "email")}
        {field("phone", copy.contactPhone, "tel")}
      </div>
      <div className="fieldrow">
        {field("contactUrl", copy.contactPage)}
        {field("bookingUrl", copy.contactBooking)}
      </div>
      <div className="row">
        <button type="submit" className="btn primary" disabled={pending}>
          {copy.saveContacts}
        </button>
        {message ? (
          <span className={message.ok ? "small green" : "rgn-error"} role="status">
            {message.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
