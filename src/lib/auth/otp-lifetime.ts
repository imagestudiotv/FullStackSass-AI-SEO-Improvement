/**
 * How long a one-time code lasts, in seconds.
 *
 * ONE constant, used by the Better Auth plugin, by the email that quotes it
 * (lib/auth.ts) and by the browser that remembers a code was sent
 * (lib/auth/email-code-memory.ts). Written twice they drift, and the failure
 * is a message that promises ten minutes over a code that died after five -
 * which reads as a broken product rather than a stale code.
 *
 * Its own module, with no imports, so client code can read it without
 * pulling in the server's auth setup.
 */
export const OTP_EXPIRES_IN_SECONDS = 10 * 60;
