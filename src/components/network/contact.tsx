"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { UGC_REL } from "@/lib/club/links";
import { saveContactDetailsAction } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { Modal } from "./modal";
import { ProfileIcon } from "./profile-icon";
import { showToast } from "./profile-toast";

/**
 * The profile's contact details for every plan (the design's
 * profileContactCard, showProfileContact, editContactDetails): the card on
 * Overview, the header's "Contact" modal, and the owner's "Edit contact
 * details" modal. The website row is rendered by the server (WebsiteLink)
 * and passed in.
 */

export type ContactDetails = { email: string | null; phone: string | null; contactUrl: string | null; bookingUrl: string | null; /** The rel of the contact and booking pages; UGC_REL unless the page says otherwise (a RepGet team profile). */ linkRel?: string };
type Member = { name: string; handle: string; logoUrl: string | null };
export type ContactCopy = ProfileCopy["contact"] & { close: string; generic: string };

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Row({ icon, label, children }: { icon: "mail" | "globe" | "phone" | "external" | "calendar"; label: string; children: ReactNode }) {
  return (
    <div className={`contact-row ${icon === "mail" ? "contact-email" : ""}`.trim()}>
      <span className="contact-row-icon">
        <ProfileIcon name={icon} />
      </span>
      <div className="grow">
        <small>{label}</small>
        {children}
      </div>
    </div>
  );
}

function Rows({ details, website, owner, copy, onAddEmail }: { details: ContactDetails; website: ReactNode; owner: boolean; copy: ContactCopy; onAddEmail: () => void }) {
  return (
    <>
      <Row icon="mail" label={copy.email}>
        {details.email ? (
          <a className="textlink" href={`mailto:${details.email}`}>
            {details.email}
          </a>
        ) : (
          <>
            <span className="muted small">{copy.notProvided}</span>
            {owner ? (
              <button type="button" className="textlink" onClick={onAddEmail}>
                <Icon name="edit" className="sm" /> {copy.addEmail}
              </button>
            ) : null}
          </>
        )}
      </Row>
      {website ? (
        <Row icon="globe" label={copy.website}>
          {website}
        </Row>
      ) : null}
      {details.phone ? (
        <Row icon="phone" label={copy.phone}>
          <a className="textlink" href={`tel:${details.phone.replace(/[^+0-9]/g, "")}`}>
            {details.phone}
          </a>
        </Row>
      ) : null}
      {details.contactUrl ? (
        <Row icon="external" label={copy.page}>
          <a className="textlink" href={details.contactUrl} target="_blank" rel={details.linkRel ?? UGC_REL}>
            {host(details.contactUrl)} <Icon name="external" className="sm" />
          </a>
        </Row>
      ) : null}
      {details.bookingUrl ? (
        <Row icon="calendar" label={copy.booking}>
          <a className="textlink" href={details.bookingUrl} target="_blank" rel={details.linkRel ?? UGC_REL}>
            {host(details.bookingUrl)} <Icon name="external" className="sm" />
          </a>
        </Row>
      ) : null}
    </>
  );
}

function EditContactModal({ profileId, details, copy, onClose }: { profileId: string; details: ContactDetails; copy: ContactCopy; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState({ email: details.email ?? "", phone: details.phone ?? "", contactUrl: details.contactUrl ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title={copy.editTitle} closeLabel={copy.close} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          start(async () => {
            const result = await saveContactDetailsAction({ profileId, ...values }).catch(() => null);
            if (result?.ok) {
              showToast(copy.saved);
              onClose();
              router.refresh();
            } else setError(result && !result.ok ? ((copy.errors as Record<string, string>)[result.error] ?? copy.generic) : copy.generic);
          });
        }}
      >
        <div className="field">
          <label htmlFor="contact-email">{copy.publicEmail}</label>
          <input id="contact-email" type="email" value={values.email} maxLength={254} placeholder="hello@yourwebsite.com" onChange={(event) => setValues({ ...values, email: event.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="contact-phone">{copy.publicPhone}</label>
          <input id="contact-phone" type="tel" value={values.phone} maxLength={30} pattern="[+0-9() .\-]{5,30}" placeholder="+39 …" onChange={(event) => setValues({ ...values, phone: event.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="contact-url">{copy.pageUrl}</label>
          <input id="contact-url" type="url" value={values.contactUrl} maxLength={500} placeholder="https://yourwebsite.com/contact" onChange={(event) => setValues({ ...values, contactUrl: event.target.value })} />
        </div>
        <p className="muted small">{copy.note}</p>
        {error ? (
          <p className="rgn-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-footer">
          <button type="submit" className="btn primary" disabled={pending}>
            <Icon name="check" /> {copy.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The Overview's Contact card: rows, "Edit" (owner) or "Contact info" (visitor), and "Send a message" for visitors. */
export function ContactCard({
  profileId,
  member,
  details,
  website,
  owner,
  locale,
  copy,
}: {
  profileId: string;
  member: Member;
  details: ContactDetails;
  website: ReactNode;
  owner: boolean;
  locale: Locale;
  copy: ContactCopy;
}) {
  const [modal, setModal] = useState<"edit" | "contact" | null>(null);
  return (
    <div className="panel pad">
      <div className="section-head">
        <h3>{copy.title}</h3>
        {owner ? (
          <button type="button" className="textlink" onClick={() => setModal("edit")}>
            <Icon name="edit" className="sm" /> {copy.edit}
          </button>
        ) : (
          <button type="button" className="textlink" onClick={() => setModal("contact")}>
            <Icon name="arrow" className="sm" /> {copy.info}
          </button>
        )}
      </div>
      <div className="contact-grid">
        <Rows details={details} website={website} owner={owner} copy={copy} onAddEmail={() => setModal("edit")} />
      </div>
      {owner ? null : (
        <div style={{ marginTop: 12 }}>
          <MessageButton handle={member.handle} name={member.name} logoUrl={member.logoUrl} locale={locale} className="btn sm" label={copy.sendMessage} />
        </div>
      )}
      {modal === "edit" ? <EditContactModal profileId={profileId} details={details} copy={copy} onClose={() => setModal(null)} /> : null}
      {modal === "contact" ? <ContactModal member={member} details={details} website={website} owner={owner} locale={locale} copy={copy} onClose={() => setModal(null)} onEdit={() => setModal("edit")} /> : null}
    </div>
  );
}

function ContactModal({
  member,
  details,
  website,
  owner,
  locale,
  copy,
  onClose,
  onEdit,
}: {
  member: Member;
  details: ContactDetails;
  website: ReactNode;
  owner: boolean;
  locale: Locale;
  copy: ContactCopy;
  onClose: () => void;
  onEdit: () => void;
}) {
  return (
    <Modal title={format(copy.modalTitle, { name: member.name })} closeLabel={copy.close} onClose={onClose}>
      <div className="contact-modal-profile row">
        <Avatar name={member.name} handle={member.handle} logoUrl={member.logoUrl} />
        <div className="grow">
          <b>{member.name}</b>
          <div className="muted small">@{member.handle}</div>
        </div>
      </div>
      <div className="contact-grid modal-contact-grid">
        <Rows details={details} website={website} owner={owner} copy={copy} onAddEmail={onEdit} />
      </div>
      <div className="form-footer">
        {owner ? (
          <button type="button" className="btn primary" onClick={onEdit}>
            <Icon name="edit" /> {copy.editContact}
          </button>
        ) : (
          <MessageButton handle={member.handle} name={member.name} logoUrl={member.logoUrl} locale={locale} className="btn primary" label={copy.send} />
        )}
      </div>
    </Modal>
  );
}

/** The header's "Contact" button: the contact modal (and from there the owner's edit modal). */
export function ContactButton({
  profileId,
  member,
  details,
  website,
  owner,
  locale,
  copy,
  label,
}: {
  profileId: string;
  member: Member;
  details: ContactDetails;
  website: ReactNode;
  owner: boolean;
  locale: Locale;
  copy: ContactCopy;
  label: string;
}) {
  const [modal, setModal] = useState<"edit" | "contact" | null>(null);
  return (
    <>
      <button type="button" className="btn" onClick={() => setModal("contact")}>
        <Icon name="mail" /> {label}
      </button>
      {modal === "contact" ? <ContactModal member={member} details={details} website={website} owner={owner} locale={locale} copy={copy} onClose={() => setModal(null)} onEdit={() => setModal("edit")} /> : null}
      {modal === "edit" ? <EditContactModal profileId={profileId} details={details} copy={copy} onClose={() => setModal(null)} /> : null}
    </>
  );
}
