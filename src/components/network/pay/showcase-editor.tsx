"use client";

import { useState, useTransition } from "react";

import { removeShowcaseItemAction, saveShowcaseItemAction } from "@/lib/club/pay-actions";
import { format } from "@/lib/i18n/format";
import type { NetworkPayCopy } from "@/lib/i18n/network-pay";

type Item = { title: string; description: string; url: string; imageUrl: string };

/** The three showcase placements, each its own small form (the design's productModal, inline). */
export function ShowcaseEditor({ profileId, items, copy, generic }: { profileId: string; items: (Item | null)[]; copy: NetworkPayCopy["showcase"]; generic: string }) {
  return (
    <div className="cards3">
      {items.map((item, index) => (
        <Slot key={index} profileId={profileId} position={index + 1} initial={item} copy={copy} generic={generic} />
      ))}
    </div>
  );
}

function Slot({ profileId, position, initial, copy, generic }: { profileId: string; position: number; initial: Item | null; copy: NetworkPayCopy["showcase"]; generic: string }) {
  const empty: Item = { title: "", description: "", url: "", imageUrl: "" };
  const [values, setValues] = useState<Item>(initial ?? empty);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const id = (key: string) => `showcase-${position}-${key}`;
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await saveShowcaseItemAction({ profileId, position, ...values });
          setMessage(result.ok ? { ok: true, text: copy.saved } : { ok: false, text: (copy.errors as Record<string, string>)[result.error] ?? generic });
        });
      }}
    >
      <div className="section-head">
        <h3>{format(copy.slot, { position })}</h3>
      </div>
      <div className="field">
        <label htmlFor={id("title")}>{copy.itemTitle}</label>
        <input id={id("title")} required maxLength={80} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={id("description")}>{copy.itemDescription}</label>
        <textarea id={id("description")} maxLength={240} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={id("url")}>{copy.itemUrl}</label>
        <input id={id("url")} maxLength={500} value={values.url} onChange={(event) => setValues({ ...values, url: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={id("image")}>{copy.itemImage}</label>
        <input id={id("image")} maxLength={500} value={values.imageUrl} onChange={(event) => setValues({ ...values, imageUrl: event.target.value })} />
      </div>
      <div className="row flexwrap">
        <button type="submit" className="btn primary sm" disabled={pending}>
          {copy.save}
        </button>
        {initial ? (
          <button
            type="button"
            className="btn sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await removeShowcaseItemAction(profileId, position);
                if (result.ok) {
                  setValues(empty);
                  setMessage(null);
                } else setMessage({ ok: false, text: generic });
              })
            }
          >
            {copy.remove}
          </button>
        ) : null}
        {message ? (
          <span className={message.ok ? "small green" : "rgn-error"} role="status">
            {message.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
