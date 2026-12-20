"use client";

import { Loader2, MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

import { confirmEmail } from "@/lib/auth/confirm-email-actions";
import { format } from "@/lib/i18n/format";
import type { PointsCopy } from "@/lib/i18n/network-points";

import styles from "./points.module.css";
import { readPoints } from "./points-store";

/** The emailed code, inside the box: points start with a confirmed address. */
export function ConfirmEmail({ email, copy }: { email: string; copy: PointsCopy["email"] }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  async function send() {
    setBusy(true);
    setNote(null);
    // Loaded when asked for: the box is on every Network page, this on one visit.
    const { authClient } = await import("@/lib/auth-client");
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    setBusy(false);
    if (error) return setNote({ text: copy.failed, bad: true });
    setSent(true);
    setCode("");
    setNote({ text: format(copy.sent, { email }), bad: false });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await confirmEmail(code);
    if (result.ok) await readPoints();
    setBusy(false);
    if (!result.ok) setNote({ text: result.error === "INVALID" ? copy.invalid : copy.expired, bad: true });
  }

  return (
    <div className={styles.email} data-points-confirm>
      <p className={styles.emailTitle}>
        <MailCheck aria-hidden="true" />
        {copy.title}
      </p>
      {sent ? (
        <form onSubmit={submit}>
          <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" aria-label={copy.label} />
          <button type="submit" className={styles.main} disabled={busy || code.length !== 6}>
            {busy ? <Loader2 className={styles.spin} aria-hidden="true" /> : null}
            {copy.confirm}
          </button>
          <button type="button" className={styles.quiet} onClick={() => void send()} disabled={busy}>
            {copy.again}
          </button>
        </form>
      ) : (
        <>
          <p>{format(copy.body, { email })}</p>
          <button type="button" className={styles.main} onClick={() => void send()} disabled={busy}>
            {busy ? <Loader2 className={styles.spin} aria-hidden="true" /> : null}
            {copy.send}
          </button>
        </>
      )}
      <p role="status" className={note?.bad ? styles.bad : undefined}>
        {note?.text}
      </p>
    </div>
  );
}
