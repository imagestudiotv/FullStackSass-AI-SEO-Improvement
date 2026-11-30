import { afterEach, describe, expect, it, vi } from "vitest";

import { OTP_EXPIRES_IN_SECONDS } from "./otp-lifetime";
import { codeSentRecently, EMAIL_CODE_KEY, forgetCodeSent, rememberCodeSent } from "./email-code-memory";

/** A reload lost the code box while the emailed code was still valid (live test 2026-11-29). */

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const EMAIL = "someone@example.test";
const SENT = Date.UTC(2026, 10, 29, 12, 0, 0);

describe("email code memory", () => {
  it("knows nothing in a fresh tab", () => {
    expect(codeSentRecently(EMAIL, SENT, memoryStore())).toBe(false);
  });

  it("restores the box for the same address within the code's lifetime, storing no code", () => {
    const store = memoryStore();
    rememberCodeSent(EMAIL, SENT, store);
    expect(codeSentRecently(EMAIL, SENT + 60_000, store)).toBe(true);
    expect(JSON.parse(store.data.get(EMAIL_CODE_KEY)!)).toEqual({ email: EMAIL, sentAt: SENT });
  });

  it("forgets a code past its lifetime", () => {
    const store = memoryStore();
    rememberCodeSent(EMAIL, SENT, store);
    expect(codeSentRecently(EMAIL, SENT + OTP_EXPIRES_IN_SECONDS * 1000, store)).toBe(false);
  });

  it("does not restore for another address", () => {
    const store = memoryStore();
    rememberCodeSent(EMAIL, SENT, store);
    expect(codeSentRecently("other@example.test", SENT + 1000, store)).toBe(false);
  });

  it("is cleared once the code is confirmed or expired", () => {
    const store = memoryStore();
    rememberCodeSent(EMAIL, SENT, store);
    forgetCodeSent(store);
    expect(store.data.has(EMAIL_CODE_KEY)).toBe(false);
    expect(codeSentRecently(EMAIL, SENT + 1000, store)).toBe(false);
  });

  it("ignores a damaged value and works without storage", () => {
    const store = memoryStore();
    store.setItem(EMAIL_CODE_KEY, "{not json");
    expect(codeSentRecently(EMAIL, SENT, store)).toBe(false);
    expect(codeSentRecently(EMAIL, SENT, null)).toBe(false);
    expect(() => rememberCodeSent(EMAIL, SENT, null)).not.toThrow();
  });
});

describe("in the browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses this tab's sessionStorage by default", () => {
    const store = memoryStore();
    vi.stubGlobal("window", { sessionStorage: store });
    rememberCodeSent(EMAIL);
    expect(codeSentRecently(EMAIL)).toBe(true);
    forgetCodeSent();
    expect(codeSentRecently(EMAIL)).toBe(false);
  });
});
