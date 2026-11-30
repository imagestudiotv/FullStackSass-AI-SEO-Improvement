import { OTP_EXPIRES_IN_SECONDS } from "@/lib/auth/otp-lifetime";

/**
 * Remembers, for this tab, that an email code was sent - so a reload keeps
 * the code box instead of asking for a new code while the first one is still
 * valid (live test 2026-11-29).
 *
 * WHAT IS STORED: the address and when it was sent. NEVER THE CODE - the
 * code only ever lives in the email and in the box the customer types it in.
 * sessionStorage, not localStorage: it is for this tab's reload, not for
 * another visit days later.
 */
export const EMAIL_CODE_KEY = "repget:email-code";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Storage disabled: nothing is remembered, which is how it worked before.
    return null;
  }
}

/** After a successful send. */
export function rememberCodeSent(email: string, now = Date.now(), store = browserStore()): void {
  try {
    store?.setItem(EMAIL_CODE_KEY, JSON.stringify({ email, sentAt: now }));
  } catch {
    // Full or refused: the box simply will not survive a reload.
  }
}

/** True when a code was sent to this address in this tab and is still within its lifetime. */
export function codeSentRecently(email: string, now = Date.now(), store = browserStore()): boolean {
  try {
    const raw = store?.getItem(EMAIL_CODE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw) as { email?: unknown; sentAt?: unknown };
    if (saved.email !== email || typeof saved.sentAt !== "number") return false;
    const age = now - saved.sentAt;
    return age >= 0 && age < OTP_EXPIRES_IN_SECONDS * 1000;
  } catch {
    return false;
  }
}

/** Once confirmed, or once the code is known to have expired. */
export function forgetCodeSent(store = browserStore()): void {
  try {
    store?.removeItem(EMAIL_CODE_KEY);
  } catch {
    // Nothing to clean.
  }
}
