"use client";

import type { Messages } from "@/lib/i18n/messages";
import Link from "next/link";
import {
  ArrowRight,
  CircleCheck,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  UserRound,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { localAuthRedirect } from "@/lib/auth/local-origin";
import { authSwitchHref, googleErrorPath } from "@/lib/auth/next";
import { isNetworkSource, newUserPath, signedInPath, withNetworkSource } from "@/lib/auth/new-user";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { Button } from "@/components/ui/button";
import { GoogleMark } from "@/components/google-mark";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import styles from "@/components/auth/sign-in-compact.module.css";
import type { NetworkSignUpCopy } from "@/lib/i18n/network-funnel";
import { RANDOM_NAME_CODE } from "@/lib/auth/random-name";

/**
 * What Better Auth's OAuth error codes mean to a customer.
 *
 * Its own codes read like internals — "account_not_linked" tells someone
 * nothing about what to do next. Anything unmapped falls back to a plain
 * sentence rather than showing the raw code.
 */
const OAUTH_ERRORS: Record<string, string> = {
  account_not_linked:
    "That email already has a password account. Sign in with your password, or contact support to link Google.",
  email_does_not_match:
    "That Google account uses a different email than the one on file.",
  account_already_linked_to_different_user:
    "That Google account is already connected to another account.",
  unable_to_link_account: "Google sign-in could not be linked to your account.",
};

/**
 * Sign-in and sign-up, following the reference design.
 *
 * No card wrapper: the reference sets the form directly on the page, beside
 * the showcase panel, and a card inside a split screen reads as a box within a
 * box.
 *
 * The reference leads with a magic link ("Email me a sign-in link") rather
 * than a password. We do not send email — no provider is configured — so a
 * magic-link button would be a button that silently does nothing. Google and a
 * password are what actually work, so they are what the form offers. If an
 * email provider is added later, the magic link belongs here as the primary
 * action, with the password behind a "sign in with a password instead" link,
 * exactly as the reference has it.
 */
export function AuthForm({
  mode,
  initialEmail = "",
  t,
  network: networkCopy = null,
}: {
  mode: "sign-in" | "sign-up";
  /**
   * The Network's sign-up words (client, 2026-12-08: "Create your free
   * Network account", "Join the Network"), given by the page for
   * /sign-up?source=network; null for every other sign-up.
   */
  network?: NetworkSignUpCopy | null;
  /**
   * The address an invitation was sent to, read from ?email= by the PAGE.
   *
   * An invitation is only accepted by an account with that exact address, so
   * typing a different one here produces an account that cannot accept it.
   * Prefilling removes that trap; the field stays editable.
   *
   * A prop rather than read here with useSearchParams in an effect. The effect
   * was written on the belief that the hook is empty during the server render
   * - true only for PRERENDERED routes, and these pages are force-dynamic -
   * and it set state inside an effect, which the React Compiler flags as a
   * cascading render. The Next docs recommend exactly this instead: read
   * searchParams in the page and pass it down.
   */
  initialEmail?: string;
  /**
   * The form's wording. Required, and passed by the page: a default here
   * would mean importing messages.ts into this client component, which
   * sends every language's whole dictionary to the browser (see
   * lib/i18n/site-chrome.ts).
   *
   * From Accept-Language, not an account: nobody is signed in on this
   * screen, so there is no stored preference to read.
   */
  t: Messages["app"]["auth"];
}) {
  const isSignUp = mode === "sign-up";

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const canonical = localAuthRedirect(window.location.href, process.env.NEXT_PUBLIC_APP_URL);
    if (canonical) window.location.replace(canonical);
  }, []);

  const [name, setName] = useState("");
  // Prefilled for an invitation - see the initialEmail prop.
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  /**
   * The eye control in the design. Worth having: a password typed blind
   * into a field with an 8-character rule is the most common reason a
   * sign-up form gets abandoned, and every browser offers this anyway.
   */
  const [showPassword, setShowPassword] = useState(false);

  /**
   * Password or a one-time code.
   *
   * Password stays the default. The code is better for somebody who never set
   * one — a Google signup, an invited collaborator — but switching the default
   * would make every returning customer press an extra button to reach the
   * field their manager already filled in.
   */
  const [method, setMethod] = useState<"password" | "code">("password");

  /**
   * Which half of the code flow is on screen: asking for the address, or
   * entering what arrived.
   *
   * One component rather than two screens, because the address typed in step
   * one is the address step two verifies, and carrying it through a
   * navigation would mean putting it in the URL.
   */
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");

  /**
   * Report a failure that happened during the OAuth round trip.
   *
   * Better Auth redirects back with ?error=<code>. Nothing read it, so a
   * refused sign-in looked like nothing happening at all. Shown once and then
   * stripped from the address, so a reload does not repeat it.
   */
  const searchParams = useSearchParams();

  /**
   * Where to land afterwards. Validated - see safeNext in lib/auth/next.ts,
   * shared with the switch link below so both apply the same rule.
   *
   * Carried through the whole flow so an invitation link that bounced an
   * unknown visitor to sign-up returns them to the invitation once they
   * have an account, instead of stranding them on the dashboard with no
   * idea what they were invited to.
   *
   * From the Network's own links (?source=network): signing in returns to
   * the Network, a new account starts the Network funnel at the website step
   * (lib/auth/new-user.ts), and the switch link keeps the marker.
   */
  const network = isNetworkSource(searchParams.get("source"));
  const next = signedInPath(searchParams.get("next"), network);
  /**
   * Where a NEW account lands. A Google sign-up from the Network's feed used
   * to land in the feed with no website: its ?next= was Google's only
   * callback. Google now gets it as newUserCallbackURL, and an email sign-up
   * goes there directly.
   */
  const newUser = newUserPath(searchParams.get("next"), network);

  useEffect(() => {
    const code = searchParams.get("error");
    if (!code) return;
    toast.error(OAUTH_ERRORS[code] ?? "Sign-in did not complete. Try again.");
    /*
      Strip ONLY the error, keeping the rest of the query. It used to reset
      the address to the bare pathname, which also threw away ?next= and
      ?email= - so a failed Google attempt from an invitation link silently
      turned into an ordinary sign-up, and the invitation was never accepted.
    */
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete("error");
    const query = rest.toString();
    window.history.replaceState(
      null,
      "",
      query ? `${window.location.pathname}?${query}` : window.location.pathname,
    );
  }, [searchParams]);

  /**
   * What to say when Better Auth refuses. Its messages are English; a 429
   * (too many attempts, lib/auth/rate-limit.ts) is the one this page can
   * predict, so it is said in the reader's language. Anything else keeps
   * Better Auth's wording, or the page's own fallback.
   */
  function failure(error: { status?: number; message?: string; code?: string }, fallback: string): string {
    if (error.code === RANDOM_NAME_CODE) return t.nameLooksRandom;
    return error.status === 429 ? t.tooManyAttempts : (error.message ?? fallback);
  }

  async function runRequest(
    request: () => Promise<{ error?: { status?: number; message?: string; code?: string } | null }>,
    onSuccess: () => void,
    fallback: string,
    google = false,
  ) {
    const setBusy = google ? setGooglePending : setPending;
    setBusy(true);
    try {
      const { error } = await request();
      if (error) {
        toast.error(failure(error, fallback));
        return;
      }
      onSuccess();
    } catch {
      toast.error(t.connectionFailed);
    } finally {
      setBusy(false);
    }
  }

  // Start one fresh authenticated request. push + refresh rendered the
  // expensive dashboard twice and could retain the previous anonymous cache.
  const enterApp = () => window.location.assign(isSignUp ? newUser : next);

  async function handleGoogle() {
    await runRequest(
      () => authClient.signIn.social({
        provider: "google",
        callbackURL: next,
        newUserCallbackURL: newUser,
        errorCallbackURL: network ? withNetworkSource(googleErrorPath(next)) : googleErrorPath(next),
      }),
      () => {}, // Better Auth performs the OAuth redirect.
      "Google sign-in failed",
      true,
    );
  }

  async function handleRequestCode() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error(t.enterEmailFirst);
      return;
    }
    await runRequest(
      () => authClient.emailOtp.sendVerificationOtp({ email: cleanEmail, type: "sign-in" }),
      () => {
        setCodeSent(true);
        setCode("");
        toast.success(t.codeSent);
      },
      t.codeNotSent,
    );
  }

  async function handleVerifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runRequest(
      () => authClient.signIn.emailOtp({ email: email.trim(), otp: code.trim() }),
      enterApp,
      t.codeInvalid,
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSignUp && password.length > MAX_PASSWORD_LENGTH) {
      toast.error(t.passwordTooLong);
      return;
    }
    const cleanEmail = email.trim();
    await runRequest(
      () => isSignUp
        ? authClient.signUp.email({ name: name.trim(), email: cleanEmail, password })
        : authClient.signIn.email({ email: cleanEmail, password }),
      enterApp,
      "Something went wrong",
    );
  }

  /** The legal line, its two documents linked (in English: /terms, /privacy). */
  const legal = t.legal.split(/(\{terms\}|\{privacy\})/).map((part, index) =>
    part === "{terms}" || part === "{privacy}" ? (
      <Link key={index} href={part === "{terms}" ? "/terms" : "/privacy"} className="underline underline-offset-2">
        {part === "{terms}" ? t.terms : t.privacy}
      </Link>
    ) : (
      part
    ),
  );

  /*
    The switch keeps ?next= and the address. It was a bare link, so an
    invitee sent to sign-up who already had an account and pressed
    "Sign in" - or sent to sign-in by "Sign in as someone else" with no
    account yet and pressed "Sign up" - arrived on a form that had
    forgotten both, finished there, and never saw the invitation again.
    `email` is whatever is in the field now, which starts as the invited
    address. See authSwitchHref. The Network's marker goes with them.
  */
  const switchBase = authSwitchHref(isSignUp ? "/sign-in" : "/sign-up", searchParams.get("next"), email);
  const switchHref = network ? withNetworkSource(switchBase) : switchBase;

  if (!isSignUp) {
    /*
      SIGN-IN: the client's compact design (2026-12-08,
      repget-sign-in-compact.html), its classes in
      components/auth/sign-in-compact.module.css. The behaviour is the one
      above: Google, a password, or a code by email (which is also the way
      back in for a forgotten password), and the code-entry step.
    */
    return (
      <div>
        <p className={styles.eyebrow}>{t.signInEyebrow}</p>
        <h1 className={styles.title}>{t.signInTitle}</h1>
        <p className={styles.sub}>{t.signInSub}</p>

        <button type="button" className={styles.google} onClick={handleGoogle} disabled={googlePending || pending}>
          {googlePending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t.redirecting}
            </>
          ) : (
            <>
              <GoogleMark className="size-[19px]" />
              {t.continueWithGoogle}
              <ArrowRight className={styles.googleArrow} size={17} strokeWidth={1.5} aria-hidden="true" />
            </>
          )}
        </button>

        <div className={styles.separator}>{t.orContinueWithEmail}</div>

        {method === "code" && codeSent ? (
          <form onSubmit={handleVerifyCode}>
            <label className={styles.label} htmlFor="otp">
              {t.codeLabel}
            </label>
            <div className={`${styles.field} ${styles.codeInput}`}>
              <KeyRound size={17} strokeWidth={1.5} aria-hidden="true" />
              <input
                id="otp"
                value={code}
                // Digits only, never more than six: a pasted code often carries a space or its sentence.
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder={t.codePlaceholder}
                autoComplete="one-time-code"
                inputMode="numeric"
                autoFocus
                required
              />
            </div>
            <p className={styles.help}>{t.codeHelp.replace("{email}", email.trim())}</p>
            <button type="submit" className={styles.primary} disabled={pending || code.length < 6}>
              {pending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  {t.verifying}
                </>
              ) : (
                <>
                  {t.verifyCode}
                  <ArrowRight size={17} strokeWidth={1.7} aria-hidden="true" />
                </>
              )}
            </button>
            {/* Both ways out: a code that never arrives is the common failure. */}
            <div className={styles.codeLinks}>
              <button type="button" className={styles.codeLink} onClick={handleRequestCode} disabled={pending}>
                {t.resendCode}
              </button>
              <button
                type="button"
                className={styles.codeLink}
                onClick={() => {
                  setCodeSent(false);
                  setCode("");
                }}
                disabled={pending}
              >
                {t.useDifferentEmail}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* In code mode Enter in the address asks for the code (it used to try a password sign-in with none). */}
            <form
              onSubmit={
                method === "code"
                  ? (event) => {
                      event.preventDefault();
                      void handleRequestCode();
                    }
                  : handleSubmit
              }
            >
              <label className={styles.label} htmlFor="email">
                {t.email}
              </label>
              <div className={styles.field}>
                <Mail size={17} strokeWidth={1.5} aria-hidden="true" />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  autoComplete="email"
                  required
                />
              </div>
              {/* Hidden, not disabled, in code mode: a greyed field beside "send a code" reads as broken. */}
              {method === "password" ? (
                <>
                  <label className={styles.label} htmlFor="password">
                    {t.password}
                  </label>
                  <div className={styles.field}>
                    <Lock size={17} strokeWidth={1.5} aria-hidden="true" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className={styles.eye}
                      onClick={() => setShowPassword((shown) => !shown)}
                      aria-label={showPassword ? t.hidePassword : t.showPassword}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={18} strokeWidth={1.5} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.5} aria-hidden="true" />}
                    </button>
                  </div>
                </>
              ) : null}
              {/* One button, two jobs: sign in, or ask for a code. The primary action never moves. */}
              <button
                type={method === "password" ? "submit" : "button"}
                onClick={method === "code" ? handleRequestCode : undefined}
                className={styles.primary}
                disabled={pending || googlePending}
              >
                {pending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    {method === "code" ? t.sendingCode : t.signingIn}
                  </>
                ) : (
                  <>
                    {method === "code" ? t.sendCode : t.signIn}
                    <ArrowRight size={17} strokeWidth={1.7} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <button
              type="button"
              className={styles.codeLink}
              onClick={() => setMethod((current) => (current === "password" ? "code" : "password"))}
            >
              {method === "password" ? t.emailMeACode : t.usePasswordInstead}
            </button>
          </>
        )}

        <p className={styles.terms}>{legal}</p>
        <p className={styles.signup}>
          {t.noAccount} <Link href={switchHref}>{t.signUp}</Link>
        </p>
      </div>
    );
  }

  // SIGN-UP: the form as it was; the Network's words when it came from the Network.
  return (
    <div>
      {/*
        In the visitor's language, like the rest of the form: an Italian
        visitor arriving from /it/... read an English heading, button, legal
        line and switch around Italian fields (found by the Italian landing
        page's E2E, 2026-11-17).
      */}
      <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{t.signUpEyebrow}</p>
      <h1
        className={
          networkCopy
            ? // The Network's heading as its design sets it (repget-network-step1-signup.html .heading): 760, 29-36px, 32px on a phone.
              "mt-3 text-[clamp(29px,2.4vw,36px)] leading-[1.13] font-[760] tracking-[-1.25px] max-[700px]:text-[32px]"
            : "mt-3 text-3xl font-semibold tracking-tight sm:text-4xl"
        }
      >
        {networkCopy?.title ?? t.signUpTitle}
      </h1>
      <p className="mt-2 text-muted-foreground">{networkCopy?.sub ?? t.signUpSub}</p>

      {/*
        Google as the primary route, given its own weight.

        Both reference designs make this the most prominent control on the
        screen — taller, rounded, its own ring — because it is one tap against
        three fields, and most people take it. The ring is the brand colour at
        low opacity rather than a heavy border, so it reads as emphasis rather
        than as an error state.
      */}
      <Button
        type="button"
        variant="outline"
        className="relative mt-8 h-14 w-full rounded-full border-primary/30 text-base font-semibold shadow-sm ring-4 ring-primary/5 transition-shadow hover:ring-primary/10"
        onClick={handleGoogle}
        disabled={googlePending || pending}
      >
        {googlePending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            {t.redirecting}
          </>
        ) : (
          <>
            <GoogleMark className="size-5" />
            {t.continueWithGoogle}
            {/*
              Pinned to the right edge rather than pushed there with ml-auto,
              which dragged the logo and label to the left. The client asked
              for them centred in the row; the arrow stays where it was.
            */}
            <ArrowRight className="absolute right-5 size-4 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </Button>

      {/* Rule with the label sitting in it, as the reference has. */}
      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">{t.orContinueWithEmail}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">{t.fullName}</Label>
          <div className="relative">
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.namePlaceholder}
              autoComplete="name"
              className="h-12 pl-10"
              required
            />
            <UserRound
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">{t.email}</Label>
          {/*
            The icon sits inside the field as drawn. relative on the wrapper
            and pl-10 on the input rather than absolute positioning against the
            whole form, so the icon travels with the field if the layout moves.
          */}
          <div className="relative">
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.emailPlaceholder}
              autoComplete="email"
              className="h-12 pl-10"
              required
            />
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">{t.password}</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.passwordPlaceholder}
              autoComplete="new-password"
              /*
                New passwords only (lib/auth/password-policy.ts). No
                maxLength: the browser would silently cut a long pasted
                password, and the full one would then never sign in.
                handleSubmit says it is too long instead.
              */
              minLength={MIN_PASSWORD_LENGTH}
              className="h-12 pr-11 pl-10"
              required
            />
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? t.hidePassword : t.showPassword}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
          {/* Stated before they choose one, not after the form rejects it. */}
          <p className="text-xs text-muted-foreground">{t.passwordHint}</p>
        </div>

        <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={pending || googlePending}>
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t.creatingAccount}
            </>
          ) : (
            <>
              {networkCopy?.button ?? t.createAccount}
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>

        {/* The Network's promise under its button, as its design has it. */}
        {networkCopy ? (
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <CircleCheck className="size-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            {networkCopy.freeNote}
          </p>
        ) : null}
      </form>

      {/*
        The legal line the reference carries. It belongs on the screen where
        someone actually agrees, not only in the footer.
      */}
      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">{legal}</p>

      <p className="mt-6 text-sm text-muted-foreground">
        {t.haveAccount}{" "}
        <Link href={switchHref} className="font-medium text-primary hover:underline">
          {t.signIn}
        </Link>
      </p>
    </div>
  );
}
