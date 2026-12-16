"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

import {
  addToCollectionAction,
  createCollectionAction,
  deleteCollectionAction,
  removeFromCollectionAction,
  reportCollectionAction,
  saveCollectionAction,
  updateCollectionAction,
} from "@/lib/club/collection-actions";
import { COLLECTION_DESCRIPTION_MAX, COLLECTION_NAME_MAX, type CollectionActionError, type CollectionFields } from "@/lib/club/collection-rules";
import { REPORT_CONTEXT_MAX, REPORT_REASONS, type ReportReason } from "@/lib/club/post-rules";
import type { SearchResults } from "@/lib/club/search";
import type { DiscoveryCopy } from "@/lib/i18n/dec17-network-discovery";
import type { FeedCopy } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";

/**
 * Business Collections' buttons and windows (16 Dec 2026 design, the
 * "Create a collection" dialog and the cards' Save): create, edit, add and
 * remove a business, delete, save and report. The server checks sign-in,
 * ownership and the limits again (lib/club/collection-actions.ts); a
 * visitor gets the join prompt.
 */

export type CollectionWords = Pick<DiscoveryCopy, "form" | "errors" | "toasts">;
type Business = { handle: string; businessName: string; logoUrl: string | null; category: string | null };

const broken = () => ({ ok: false as const, error: "generic" as const });

/** Picks one business by name: the Network's own search, so only visible profiles appear. */
function BusinessPicker({ words, chosen, onChoose }: { words: CollectionWords; chosen: Business | null; onChoose: (business: Business | null) => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; profiles: Business[] } | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/network/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (response.ok) setFound({ q, profiles: ((await response.json()) as SearchResults).profiles });
      } catch {
        // Aborted by the next keystroke, or offline: the previous names stay.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);
  if (chosen) {
    return (
      <div className="field">
        <span className="gh-label">{words.form.business}</span>
        <div className="gh-chosen">
          <Avatar name={chosen.businessName} handle={chosen.handle} logoUrl={chosen.logoUrl} size="small" />
          <strong>{chosen.businessName}</strong>
          <button type="button" className="btn sm" onClick={() => onChoose(null)}>
            {words.form.change}
          </button>
        </div>
      </div>
    );
  }
  const names = q && found ? found.profiles : [];
  return (
    <div className="field">
      <label htmlFor={id}>{words.form.business}</label>
      <input
        id={id}
        type="search"
        value={query}
        maxLength={80}
        autoComplete="off"
        placeholder={words.form.businessPh}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          // Enter takes the first name; it does not send the form without a business.
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (found?.q === q && names[0]) onChoose(names[0]);
        }}
      />
      <div className="gh-names" aria-live="polite">
        {names.map((business) => (
          <button key={business.handle} type="button" onClick={() => onChoose(business)}>
            <Avatar name={business.businessName} handle={business.handle} logoUrl={business.logoUrl} size="small" />
            <span>
              <strong>{business.businessName}</strong>
              <small>
                @{business.handle}
                {business.category ? ` · ${business.category}` : ""}
              </small>
            </span>
          </button>
        ))}
        {q && found?.q === q && names.length === 0 ? <p className="muted small">{words.form.noBusiness}</p> : null}
      </div>
    </div>
  );
}

function FormError({ text }: { text: string | null }) {
  return text ? (
    <p className="gh-error" role="alert">
      {text}
    </p>
  ) : null;
}

function FieldsForm({
  words,
  initial,
  withBusiness,
  submit,
  onSubmit,
  onCancel,
}: {
  words: CollectionWords;
  initial: CollectionFields;
  withBusiness: boolean;
  submit: string;
  /** The error to show, or null when it is done. */
  onSubmit: (fields: CollectionFields, handle: string) => Promise<CollectionActionError | null>;
  onCancel: () => void;
}) {
  const [business, setBusiness] = useState<Business | null>(null);
  const [visibility, setVisibility] = useState(initial.visibility);
  const [error, setError] = useState<CollectionActionError | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (withBusiness && !business) return setError("business");
        setError(null);
        start(async () => {
          const fields = { name: String(form.get("name") ?? ""), description: String(form.get("description") ?? ""), visibility };
          const failed = await onSubmit(fields, business?.handle ?? "").catch(() => "generic" as const);
          if (failed) setError(failed);
        });
      }}
    >
      <label className="field">
        <span className="gh-label">{words.form.name}</span>
        <input name="name" required maxLength={COLLECTION_NAME_MAX} defaultValue={initial.name} autoComplete="off" autoFocus />
      </label>
      <label className="field">
        <span className="gh-label">{words.form.description}</span>
        <input name="description" required maxLength={COLLECTION_DESCRIPTION_MAX} defaultValue={initial.description} autoComplete="off" />
      </label>
      {withBusiness ? <BusinessPicker words={words} chosen={business} onChoose={setBusiness} /> : null}
      <label className="field">
        <span className="gh-label">{words.form.who}</span>
        <select name="visibility" value={visibility} onChange={(event) => setVisibility(event.target.value === "private" ? "private" : "public")}>
          <option value="public">{words.form.public}</option>
          <option value="private">{words.form.private}</option>
        </select>
      </label>
      <FormError text={error ? words.errors[error] : null} />
      <div className="form-footer">
        <button type="button" className="btn" onClick={onCancel}>
          {words.form.cancel}
        </button>
        <button type="submit" className="btn n17-dark" disabled={pending}>
          {submit}
        </button>
      </div>
    </form>
  );
}

/** "+ Create collection". `canCreate` false: the member has no visible profile. */
export function CreateCollectionButton({ words, label, canCreate, signInHref, doneHref }: { words: CollectionWords; label: string; canCreate: boolean; signInHref: string | null; doneHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn gh-btn"
        onClick={() => {
          if (signInHref) return askToJoin(signInHref);
          if (!canCreate) return showToast(words.errors.no_profile, "error");
          setOpen(true);
        }}
      >
        <Icon name="plus" className="sm" /> {label}
      </button>
      {open ? (
        <Modal title={words.form.createTitle} size="narrow" closeLabel={words.form.cancel} onClose={() => setOpen(false)}>
          <FieldsForm
            words={words}
            initial={{ name: "", description: "", visibility: "public" }}
            withBusiness
            submit={words.form.submitCreate}
            onCancel={() => setOpen(false)}
            onSubmit={async (fields, handle) => {
              const result = await createCollectionAction({ ...fields, handle });
              if (!result.ok) return result.error;
              setOpen(false);
              showToast(words.toasts.created);
              router.push(doneHref, { scroll: false });
              router.refresh();
              return null;
            }}
          />
        </Modal>
      ) : null}
    </>
  );
}

/** The owner's buttons on their collection: add a business, edit, delete. */
export function OwnerControls({
  words,
  labels,
  collection,
  listHref,
}: {
  words: CollectionWords;
  labels: { edit: string; add: string; del: string; deleteAsk: string };
  collection: { id: string } & CollectionFields;
  listHref: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"edit" | "add" | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [error, setError] = useState<CollectionActionError | null>(null);
  const [pending, start] = useTransition();
  const close = () => {
    setOpen(null);
    setBusiness(null);
    setError(null);
  };
  const add = () => {
    if (!business) return setError("business");
    setError(null);
    start(async () => {
      const result = await addToCollectionAction(collection.id, business.handle).catch(broken);
      if (!result.ok) return setError(result.error);
      close();
      showToast(words.toasts.added);
      router.refresh();
    });
  };
  const remove = () => {
    if (!window.confirm(labels.deleteAsk)) return;
    start(async () => {
      const result = await deleteCollectionAction(collection.id).catch(broken);
      if (!result.ok) return showToast(words.errors[result.error], "error");
      showToast(words.toasts.deleted);
      router.replace(listHref, { scroll: false });
    });
  };
  return (
    <>
      <button type="button" className="btn gh-btn" disabled={pending} onClick={() => setOpen("add")}>
        <Icon name="plus" className="sm" /> {labels.add}
      </button>
      <button type="button" className="btn gh-btn" disabled={pending} onClick={() => setOpen("edit")}>
        <Icon name="edit" className="sm" /> {labels.edit}
      </button>
      <button type="button" className="btn gh-btn" disabled={pending} onClick={remove}>
        {labels.del}
      </button>
      {open === "edit" ? (
        <Modal title={words.form.editTitle} size="narrow" closeLabel={words.form.cancel} onClose={close}>
          <FieldsForm
            words={words}
            initial={collection}
            withBusiness={false}
            submit={words.form.submitEdit}
            onCancel={close}
            onSubmit={async (fields) => {
              const result = await updateCollectionAction(collection.id, fields);
              if (!result.ok) return result.error;
              close();
              showToast(words.toasts.updated);
              router.refresh();
              return null;
            }}
          />
        </Modal>
      ) : null}
      {open === "add" ? (
        <Modal title={words.form.addTitle} size="narrow" closeLabel={words.form.cancel} onClose={close}>
          <BusinessPicker words={words} chosen={business} onChoose={setBusiness} />
          <FormError text={error ? words.errors[error] : null} />
          <div className="form-footer">
            <button type="button" className="btn" onClick={close}>
              {words.form.cancel}
            </button>
            <button type="button" className="btn n17-dark" disabled={pending} onClick={add}>
              {words.form.submitAdd}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function RemoveBusinessButton({ words, label, ariaLabel, collectionId, profileId }: { words: CollectionWords; label: string; ariaLabel: string; collectionId: string; profileId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn gh-btn"
      aria-label={ariaLabel}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await removeFromCollectionAction(collectionId, profileId).catch(broken);
          if (!result.ok) return showToast(words.errors[result.error], "error");
          showToast(words.toasts.removed);
          router.refresh();
        })
      }
    >
      {label}
    </button>
  );
}

export function SaveCollectionButton({
  words,
  labels,
  collectionId,
  initialOn,
  signInHref,
}: {
  words: CollectionWords;
  labels: { save: string; saved: string; aria: string };
  collectionId: string;
  initialOn: boolean;
  signInHref: string | null;
}) {
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={on ? "btn gh-btn on" : "btn gh-btn"}
      aria-pressed={on}
      aria-label={labels.aria}
      disabled={pending}
      onClick={() => {
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await saveCollectionAction(collectionId).catch(broken);
          if (!result.ok) return showToast(words.errors[result.error], "error");
          setOn(result.on);
          showToast(result.on ? words.toasts.saved : words.toasts.unsaved);
        });
      }}
    >
      <Icon name="bookmark" className="sm" /> {on ? labels.saved : labels.save}
    </button>
  );
}

export function ReportCollectionButton({
  words,
  label,
  report,
  menu,
  collectionId,
  signInHref,
}: {
  words: CollectionWords;
  label: string;
  report: DiscoveryCopy["report"];
  /** The feed's report words: the same reasons everywhere. */
  menu: Pick<FeedCopy["menu"], "reason" | "reasons" | "context" | "contextPlaceholder" | "submitReport">;
  collectionId: string;
  signInHref: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [context, setContext] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="btn gh-btn" onClick={() => (signInHref ? askToJoin(signInHref) : setOpen(true))}>
        <Icon name="flag" className="sm" /> {label}
      </button>
      {open ? (
        <Modal title={report.title} size="narrow" closeLabel={words.form.cancel} onClose={() => setOpen(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              start(async () => {
                const result = await reportCollectionAction(collectionId, reason, context).catch(broken);
                if (!result.ok) return showToast(words.errors[result.error], "error");
                setOpen(false);
                setContext("");
                showToast(result.state === "already" ? report.already : report.done);
              });
            }}
          >
            <label className="field">
              <span className="gh-label">{menu.reason}</span>
              <select name="reason" value={reason} onChange={(event) => setReason(event.target.value as ReportReason)}>
                {REPORT_REASONS.map((key) => (
                  <option key={key} value={key}>
                    {menu.reasons[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="gh-label">{menu.context}</span>
              <textarea name="context" maxLength={REPORT_CONTEXT_MAX} placeholder={menu.contextPlaceholder} value={context} onChange={(event) => setContext(event.target.value)} />
            </label>
            <div className="form-footer">
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {words.form.cancel}
              </button>
              <button type="submit" className="btn n17-dark" disabled={pending}>
                {menu.submitReport}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
