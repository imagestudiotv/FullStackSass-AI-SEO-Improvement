import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP, organization } from "better-auth/plugins";
import { sql } from "drizzle-orm";

import { OTP_EXPIRES_IN_SECONDS } from "@/lib/auth/otp-lifetime";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { previewTrustedOrigins } from "@/lib/auth/preview-origin";
import { looksLikeRandomName, RANDOM_NAME_CODE } from "@/lib/auth/random-name";
import { AUTH_IP_HEADERS, authRateLimit, OTP_RATE_LIMIT } from "@/lib/auth/rate-limit";
import { createAuthRateLimitStorage } from "@/lib/auth/rate-limit-store";
import { db } from "@/lib/db";
import { sendOtpEmail } from "@/lib/email/otp";
import * as schema from "@/lib/db/schema";

/** How long a one-time code lasts, in seconds: shared with the browser (lib/auth/otp-lifetime.ts). */
const OTP_EXPIRES_IN = OTP_EXPIRES_IN_SECONDS;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "workspace"
  );
}

/**
 * Every user needs an organization: a website is attached to one, and a null
 * active organization causes confusing failures later. Created here rather
 * than via auth.api.createOrganization, which cannot be called from inside
 * this config without making `auth` circular (and therefore `any`).
 */
export async function ensureOrganization(user: {
  id: string;
  name?: string | null;
  email: string;
}): Promise<void> {
  /*
    One transaction holding a per-user lock, so the check and the insert
    cannot interleave. Without it, two requests for a user with no workspace
    - the layout and the page render in parallel and both reach requireOrg,
    or the signup hook racing the first page load - each saw "no membership"
    and each created a workspace, leaving the customer with two. The lock is
    released when the transaction ends; the second caller then finds the
    first one's row and returns.
  */
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);

    const existing = await tx.query.member.findFirst({
      where: (member, { eq }) => eq(member.userId, user.id),
    });
    if (existing) return;

    const displayName = user.name?.trim() || user.email.split("@")[0];
    const organizationId = crypto.randomUUID();

    await tx.insert(schema.organization).values({
      id: organizationId,
      name: `${displayName}'s Workspace`,
      slug: `${slugify(displayName)}-${organizationId.slice(0, 8)}`,
      createdAt: new Date(),
    });

    await tx.insert(schema.member).values({
      id: crypto.randomUUID(),
      organizationId,
      userId: user.id,
      role: "owner",
      createdAt: new Date(),
    });
  });
}

/**
 * Better Auth instance, built on first use.
 *
 * Deferred for the same reason as the database and Stripe clients: `next
 * build` evaluates every route module to collect page data, and a
 * module-scope `required()` throw fails the whole build on any machine
 * without the secrets — a fresh Vercel deploy, CI, or a new clone. The
 * secrets are still mandatory; they are simply demanded when a request needs
 * them rather than when the file is imported.
 */
function createAuth() {
  return betterAuth({
    appName: "RepGet",
    secret: required("BETTER_AUTH_SECRET"),
    baseURL: required("BETTER_AUTH_URL"),
    // A preview's own addresses, on a preview only (lib/auth/preview-origin.ts); [] on the real site.
    trustedOrigins: previewTrustedOrigins(),
    database: drizzleAdapter(db, {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      // For new passwords only; one constant shared with every form (lib/auth/password-policy.ts).
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },

    // Attempts per visitor on each sign-in door - see lib/auth/rate-limit.ts.
    rateLimit: { ...authRateLimit(), customStorage: createAuthRateLimitStorage() },
    advanced: {
      ipAddress: { ipAddressHeaders: AUTH_IP_HEADERS },
    },

    /**
     * Endpoints that mark an address VERIFIED without clearing the access an
     * unverified account already had, and that nothing in this app uses.
     *
     * Signup does not verify addresses, so someone can register a victim's
     * (or an administrator's) address with their own password and keep that
     * session. If the owner then proved the mailbox through one of these
     * endpoints, the account would become verified with the intruder's
     * password and session still attached - and lib/admin/guard.ts treats a
     * verified allowlisted address as an administrator.
     *
     * The paths the app does use are safe: signing in with a one-time code
     * revokes every password, linked account and session that predates the
     * proof (Better Auth's revokeUnprovenAccountAccess), and Google is not
     * linked to an unverified local account (accountLinking's
     * requireLocalEmailVerified, true by default in Better Auth 1.7). Email
     * changes stay disabled: neither `user.changeEmail` nor the plugin's
     * `changeEmail` is enabled.
     *
     * Disabled at the HTTP router, which is what an outside caller reaches.
     */
    disabledPaths: [
      "/email-otp/verify-email",
      "/email-otp/request-password-reset",
      "/forget-password/email-otp",
      "/email-otp/reset-password",
      "/verify-email",
      "/request-password-reset",
      "/reset-password",
      /*
        "Is this the password?" for anyone holding a session - unused here,
        and a way round the attempt limit on /change-password: a stolen
        session could guess the password ~600 times a minute on this path,
        then change it once (found in review, 2026-10-04). Server code can
        still call auth.api.verifyPassword; only the HTTP route is closed.
      */
      "/verify-password",
    ],
    socialProviders: {
      google: {
        clientId: required("GOOGLE_CLIENT_ID"),
        clientSecret: required("GOOGLE_CLIENT_SECRET"),
      },
    },

    /**
     * Let someone who signed up with a password also sign in with Google.
     *
     * Without this, "Continue with Google" on an address that already has a
     * password account bounced to /?error=account_not_linked and signed
     * nobody in. Better Auth refuses to attach a second provider to an
     * existing user unless the provider is trusted or the email arrives
     * verified — see the check in its oauth callback:
     *
     *   !trustedProviders.includes(provider.id) && !userInfo.emailVerified
     *
     * Trusting Google is safe here in a way trusting an arbitrary provider
     * would not be: Google verifies the mailbox itself, so proving control of
     * the Google account proves control of the address the password account
     * was opened with. The risk this check guards against — a provider that
     * lets anyone claim any email — does not apply to it.
     *
     * allowDifferentEmails stays off. Linking is only ever the SAME address;
     * a different one is a different person until they say otherwise.
     */
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
      },
    },
    /**
     * The dashboard language, so updateUser() can write it.
     *
     * Better Auth rejects any field it does not know about, so the column
     * existing in the schema is not enough — without this the Settings
     * dropdown would save nothing and report success.
     *
     * Not `required`: an account created before this shipped has no value,
     * and resolveAppLocale treats null as "never chose" rather than an error.
     */
    user: {
      additionalFields: {
        locale: {
          type: "string",
          required: false,
          input: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          /*
            A name that is a random string of letters is a bot's (22 Dec
            2026, lib/auth/random-name.ts): refused before the account,
            its workspace and its welcome emails exist. The form shows its
            own words for the code (app.auth.nameLooksRandom).
          */
          before: async (user) => {
            if (looksLikeRandomName(user.name)) {
              console.warn("[auth] a sign-up was refused: its name looks random");
              throw APIError.from("BAD_REQUEST", { message: "Please enter your real name.", code: RANDOM_NAME_CODE });
            }
          },
          after: async (user, context) => {
            /**
             * Never fail signup over this.
             *
             * Better Auth runs this after the user row is committed, so a
             * throw here leaves an account that exists but cannot be used,
             * and the hook fires once and never retries. That is how a user
             * ended up with no organization and a blank page after every
             * sign-in.
             *
             * (app)/layout.tsx now creates the workspace on the next request
             * if this did not, so losing it here is recoverable rather than
             * permanent. Logged loudly because it should not happen.
             */
            try {
              await ensureOrganization(user);
            } catch (error) {
              console.error(
                "[auth] could not create a workspace at signup; the app layout will retry",
                error,
              );
            }

            /*
              The cash partner program records, once, whether this NEW
              account may be attributed to a partner (and to which, from the
              partner cookie). Only here: an existing account never gets
              eligibility. Imported on demand so this config module does not
              depend on the partner program's module graph; it never throws.
            */
            try {
              const { capturePartnerSignup } = await import("@/lib/partners/presentation/signup-hook");
              await capturePartnerSignup(user, context);
            } catch (error) {
              console.error("[auth] partner signup capture could not run", error);
            }

            /*
              The Network's invitation link (/network/join/<handle>, wave 2):
              a new account opened from it is recorded once for the inviting
              profile; validated later (verified email + a website). Never throws.
            */
            try {
              const { captureClubReferral } = await import("@/lib/club/referrals");
              await captureClubReferral(user, context as Parameters<typeof captureClubReferral>[1]);
            } catch (error) {
              console.error("[auth] Network referral capture could not run", error);
            }

            /*
              A sign-up that came from a free tool (the tool cookie, set when
              the tool was used) is counted for that tool, once, for Admin ->
              Free tools. On demand, like the partner capture; never throws.
            */
            try {
              const { captureToolSignup } = await import("@/lib/tools/tool-tracking");
              await captureToolSignup(user, context as Parameters<typeof captureToolSignup>[1]);
            } catch (error) {
              console.error("[auth] free tool signup capture could not run", error);
            }

            /*
              The welcome email, and the setup reminder a few hours later
              (inngest/functions/lifecycle-emails.ts). Queued through the
              outbox, not sent here: signing up must not wait on an email
              provider. The browser's language goes with it, for the emails
              of someone who never picks one in Settings. Keyed by the user,
              so a repeated hook is one job; sends nothing while the
              lifecycle emails are switched off. Never fails signup.
            */
            try {
              const [{ queueJob }, { localeFromAcceptLanguage }] = await Promise.all([
                import("@/inngest/send"),
                import("@/lib/i18n/app-locale"),
              ]);
              const hook = context as { headers?: HeadersInit | Headers; request?: Request } | null;
              const headers = new Headers(hook?.headers ?? hook?.request?.headers ?? undefined);
              await queueJob({
                id: `lifecycle-signup:${user.id}`,
                name: "email/user.signed-up",
                data: { userId: user.id, locale: localeFromAcceptLanguage(headers.get("accept-language")) },
              });
            } catch (error) {
              console.error("[auth] the sign-up emails could not be queued", error);
            }
          },
        },
      },
    },
    plugins: [
      /**
       * One-time codes by email: sign in without a password, verify an
       * address, reset a password.
       *
       * A code rather than a magic link. A link in an email is followed by
       * corporate mail scanners, by link previews, and by whichever device
       * happens to open the message — none of which is the device trying to
       * sign in. A six-digit number typed into the page the person already
       * has open cannot be consumed by anything else.
       */
      emailOTP({
        /**
         * HASHED, not the default "plain".
         *
         * Better Auth stores the code as written unless told otherwise, so a
         * leaked database would hand over every live code — and a live code
         * is a sign-in. Hashing costs nothing here because the plugin only
         * ever compares, never reads one back.
         */
        storeOTP: "hashed",

        /**
         * Ten minutes rather than the default five.
         *
         * Long enough to find the email on a phone while sitting at a
         * laptop, short enough that a code left in an inbox is not a standing
         * key. The email says the same number — see expiresInSeconds below —
         * so the promise and the enforcement cannot drift.
         */
        expiresIn: OTP_EXPIRES_IN,

        /*
          Three tries, the default, stated because it is a security property
          rather than a detail: six digits is a million combinations, and
          without a cap an attacker holding an address could simply work
          through them.
        */
        allowedAttempts: 3,

        // And 3 requests a minute per visitor on each code path (lib/auth/rate-limit.ts).
        rateLimit: OTP_RATE_LIMIT,

        /**
         * Sending never throws, and that is deliberate.
         *
         * sendEmail reports failures rather than rejecting, so a provider
         * outage leaves the code issued and unsent instead of failing the
         * whole request halfway — the same rule the rest of lib/email
         * follows. Logged loudly so an unsent code is findable, because to
         * the customer it looks identical to an email that never arrived.
         */
        async sendVerificationOTP({ email, otp, type }) {
          const result = await sendOtpEmail({
            to: email,
            code: otp,
            purpose: type,
            expiresInSeconds: OTP_EXPIRES_IN,
          });

          if (!result.ok) {
            console.error("[auth] could not send one-time code", {
              type,
              error: result.error,
            });
          }
        },
      }),
      organization({
        /**
         * Customers do not create workspaces.
         *
         * A workspace is the billing container, made once at signup; websites
         * are what a customer adds, and each carries its own subscription.
         * Leaving this open let someone create a second workspace with its own
         * plan and its own credit balance — splitting their account for no
         * benefit they asked for, and undercutting per-site billing.
         *
         * Closed at the API as well as removing the button: the endpoint is
         * reachable whether or not anything renders a form for it.
         */
        allowUserToCreateOrganization: false,
        /**
         * Nor delete them. The plugin's /organization/delete is a bare row delete
         * open to any workspace owner: no billing guard, no audit entry, and every
         * link the workspace hosts left holding another customer's credits.
         * Deleting a workspace is the guarded admin action (deleteOrganization,
         * lib/websites/deletion.ts); nothing in the app calls this endpoint.
         */
        disableOrganizationDeletion: true,
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

function getAuth(): Auth {
  if (!instance) {
    instance = createAuth();
  }
  return instance;
}

/**
 * Proxy so `auth.api.getSession(...)` and `toNextJsHandler(auth)` keep working
 * unchanged while construction stays deferred to first use.
 *
 * The target is a FUNCTION, not an object literal. Better Auth's handler is
 * callable, and toNextJsHandler invokes it directly — a Proxy wrapping `{}`
 * has no [[Call]] behaviour and fails at runtime with "auth is not a
 * function", which no build or type check catches.
 */
export const auth = new Proxy(function () {} as unknown as Auth, {
  get(_target, property, receiver) {
    return Reflect.get(getAuth(), property, receiver);
  },
  has(_target, property) {
    return Reflect.has(getAuth(), property);
  },
  apply(_target, thisArg, args) {
    return Reflect.apply(
      getAuth() as unknown as (...a: unknown[]) => unknown,
      thisArg,
      args,
    );
  },
});
