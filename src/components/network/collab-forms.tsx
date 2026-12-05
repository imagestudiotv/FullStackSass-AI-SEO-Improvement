"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { requestCollaborationAction, respondCollaborationAction, reviewCollaborationAction, withdrawCollaborationAction } from "@/lib/club/collab-actions";
import { COLLAB_REVIEW_MAX, COLLAB_TITLE_MAX } from "@/lib/club/engage-config";
import { format } from "@/lib/i18n/format";
import type { GrowthCopy } from "@/lib/i18n/network-growth";

import { EngageIcon } from "./engage-icon";

/**
 * The collaboration flow's forms (/network/collaborations): ask a partner
 * by @handle, confirm or decline a request, withdraw one, write a review.
 * The server checks everything again (lib/club/collab-actions.ts).
 */

type Copy = GrowthCopy["collab"];

const errorText = (copy: Copy, error: string) => copy.errors[error as keyof Copy["errors"]] ?? copy.errors.generic;

export function CollabRequestForm({ asProfileId, partner, copy }: { asProfileId: string; partner: string; copy: Copy }) {
  const router = useRouter();
  const id = useId();
  const [handle, setHandle] = useState(partner);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await requestCollaborationAction({ asProfileId, partnerHandle: handle, title });
          if (result.ok) {
            setNote({ ok: true, text: format(copy.sent, { name: result.partnerName }) });
            setHandle("");
            setTitle("");
            router.refresh();
          } else setNote({ ok: false, text: errorText(copy, result.error) });
        });
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-partner`}>{copy.partner}</label>
        <input id={`${id}-partner`} value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@handle" required maxLength={41} autoComplete="off" />
        <span className="hint">{copy.partnerHint}</span>
      </div>
      <div className="field">
        <label htmlFor={`${id}-title`}>{copy.what}</label>
        <input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} required minLength={3} maxLength={COLLAB_TITLE_MAX} />
        <span className="hint">{copy.whatHint}</span>
      </div>
      {note ? (
        <p className={note.ok ? "rgn-ok" : "rgn-error"} role="status">
          {note.text}
        </p>
      ) : null}
      <button type="submit" className="btn primary" disabled={pending}>
        <EngageIcon name="handshake" /> {copy.send}
      </button>
    </form>
  );
}

export function CollabRespondButtons({ collaborationId, copy }: { collaborationId: string; copy: Copy }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const answer = (accept: boolean) =>
    start(async () => {
      const result = await respondCollaborationAction(collaborationId, accept);
      if (result.ok) router.refresh();
      else setError(errorText(copy, result.error));
    });
  return (
    <div className="row flexwrap">
      <button type="button" className="btn primary sm" disabled={pending} onClick={() => answer(true)}>
        <EngageIcon name="check" /> {copy.confirm}
      </button>
      <button type="button" className="btn sm" disabled={pending} onClick={() => answer(false)}>
        {copy.decline}
      </button>
      {error ? <span className="rgn-error small">{error}</span> : null}
    </div>
  );
}

export function CollabWithdrawButton({ collaborationId, copy }: { collaborationId: string; copy: Copy }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className="btn sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await withdrawCollaborationAction(collaborationId);
            if (result.ok) router.refresh();
            else setError(errorText(copy, result.error));
          })
        }
      >
        {copy.withdraw}
      </button>
      {error ? <span className="rgn-error small">{error}</span> : null}
    </>
  );
}

export function CollabReviewForm({ collaborationId, name, initial, copy }: { collaborationId: string; name: string; initial: string; copy: Copy }) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState(initial);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      style={{ marginTop: 10 }}
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await reviewCollaborationAction(collaborationId, text);
          if (result.ok) {
            setNote({ ok: true, text: copy.reviewed });
            router.refresh();
          } else setNote({ ok: false, text: errorText(copy, result.error) });
        });
      }}
    >
      <div className="field">
        <label htmlFor={`${id}-review`}>{format(copy.reviewLabel, { name })}</label>
        <textarea id={`${id}-review`} value={text} onChange={(event) => setText(event.target.value)} required minLength={20} maxLength={COLLAB_REVIEW_MAX} />
        <span className="hint">{copy.reviewHint}</span>
      </div>
      {note ? (
        <p className={note.ok ? "rgn-ok" : "rgn-error"} role="status">
          {note.text}
        </p>
      ) : null}
      <button type="submit" className="btn sm" disabled={pending}>
        <EngageIcon name="check" /> {copy.saveReview}
      </button>
    </form>
  );
}
