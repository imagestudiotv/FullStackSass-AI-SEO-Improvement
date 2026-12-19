"use client";

import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { codeSentRecently, forgetCodeSent, rememberCodeSent } from "@/lib/auth/email-code-memory";
import { confirmEmail } from "@/lib/auth/confirm-email-actions";
import { startFreePlanAction } from "@/lib/plans/free-plan-actions";
import type { StartFreePlanRefusal } from "@/lib/plans/free-plan-server";

/*
  The plan step's Free card was here until Free closed for new customers
  (2026-12-19). The two hooks stay: the growth plan's billing step and the
  Network plan step use them.
*/

/** What the email code did, for the screen to say in its own words. */
export type EmailCodeNotice = "sent" | "send_failed" | "confirmed" | "invalid" | "expired";

/**
 * The email code before Free (and before the paid plans' free trial): sent
 * only when asked for, through Better Auth's own rate-limited route, then
 * confirmed by confirmEmail. Shared with the growth plan's billing step
 * ((marketing)/growth-plan/billing-step.tsx), which says the same things in
 * the visitor's language, so the two cannot come to behave differently.
 */
export function useEmailCode({
  email,
  emailVerified,
  onNotice,
}: {
  email: string;
  emailVerified: boolean;
  onNotice: (notice: EmailCodeNotice) => void;
}) {
  const [verified, setVerified] = useState(emailVerified);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCodeValue] = useState("");
  const [busy, setBusy] = useState<"send" | "confirm" | null>(null);

  /*
    A reload keeps the code box while the code sent in this tab is still
    valid (lib/auth/email-code-memory.ts), instead of offering to send
    another. Read after mount, not in useState's initialiser: the server has
    no sessionStorage, so reading it during render would hydrate a different
    markup from the one the server sent.
  */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only storage, read once after hydration
    if (!emailVerified && codeSentRecently(email)) setCodeSent(true);
  }, [email, emailVerified]);

  async function sendCode() {
    setBusy("send");
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    setBusy(null);
    if (error) {
      onNotice("send_failed");
      return;
    }
    setCodeSent(true);
    setCodeValue("");
    rememberCodeSent(email);
    onNotice("sent");
  }

  async function submitCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("confirm");
    const result = await confirmEmail(code);
    setBusy(null);
    if (result.ok) {
      forgetCodeSent();
      setVerified(true);
      onNotice("confirmed");
      return;
    }
    // A mistyped code can be typed again; an expired one needs a new send, so the reload memory goes.
    if (result.error !== "INVALID") forgetCodeSent();
    onNotice(result.error === "INVALID" ? "invalid" : "expired");
  }

  /** Digits only, never more than six: a pasted code often carries a space or the sentence around it. */
  const setCode = (value: string) => setCodeValue(value.replace(/\D/g, "").slice(0, 6));

  return { verified, setVerified, codeSent, code, setCode, busy, sendCode, submitCode };
}

/**
 * The one button that starts Free (startFreePlanAction), shared with the
 * growth plan's billing step. `onRefused` gets the server's words, already in
 * the reader's language; "full" also turns the card to the paid plans.
 */
export function useStartFree({
  websiteId,
  full: initiallyFull,
  onStarted,
  onRefused,
}: {
  websiteId: string;
  full: boolean;
  onStarted: (next: string) => void;
  onRefused: (error: string, reason: StartFreePlanRefusal) => void;
}) {
  const [starting, setStarting] = useState(false);
  const [full, setFull] = useState(initiallyFull);

  async function start() {
    setStarting(true);
    const result = await startFreePlanAction(websiteId);
    if (result.ok) {
      onStarted(result.next);
      return;
    }
    setStarting(false);
    if (result.reason === "full") setFull(true);
    onRefused(result.error, result.reason);
  }

  return { starting, full, start };
}
