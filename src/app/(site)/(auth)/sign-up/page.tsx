import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/auth/next";
import { getSession } from "@/lib/auth-guard";
import { isNetworkSource } from "@/lib/auth/new-user";
import { getAuthMessages } from "@/lib/i18n/app-locale";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";

export const metadata = { title: "Sign up" };

/**
 * Someone already signed in has no business on this page - but WHERE they are
 * sent matters. It used to be the dashboard unconditionally, which quietly
 * broke invitation links: the invited person, already signed in, clicked the
 * link, was bounced here, and then bounced on to the dashboard with the
 * invitation forgotten. ?next= is honoured so they land where they were going.
 *
 * Validated by the same function the form uses - a path on this origin only,
 * never an absolute URL. See safeNext in lib/auth/next.ts. This used to be a
 * copy of those checks written out here, and the copy fell behind: it let
 * "/<TAB>/evil.com" through, which a browser turns into "//evil.com" once it
 * strips the tab - an open redirect from our own sign-in page. One function
 * is one rule.
 */
export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up">) {
  const { next, email, source } = await searchParams;
  const safe = safeNext(typeof next === "string" ? next : null);

  if (await getSession()) {
    redirect(safe);
  }
  const { t, locale } = await getAuthMessages();
  return (
    <AuthForm
      mode="sign-up"
      /* An invitation link carries the invited address. See AuthForm. */
      initialEmail={typeof email === "string" ? email : ""}
      t={t.app.auth}
      /* From the Network's links (?source=network): its own heading and button (lib/i18n/network-funnel.ts). */
      network={isNetworkSource(typeof source === "string" ? source : null) ? networkFunnelCopy(locale).signUp : null}
    />
  );
}
