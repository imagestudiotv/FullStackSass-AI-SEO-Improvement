import type { Metadata } from "next";

import { HideProfileForm } from "@/components/network/hide-form";
import { verifyHideToken } from "@/lib/club/hide-token";
import { organizationProfiles } from "@/lib/club/profiles";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";

import "@/components/network/network.css";

/**
 * The one-click "hide my profile" link from the "your business is on the
 * RepGet Network" email (lib/club/hide-token.ts). Opening it changes
 * nothing - mail scanners open links - the button does, without signing in.
 * In the email's language (?l=it).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Hide your Network profile", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ l?: string }> };

export default async function HideProfilePage({ params, searchParams }: Props) {
  const [{ token }, { l }] = await Promise.all([params, searchParams]);
  const locale = l && isLocale(l) ? l : DEFAULT_LOCALE;
  const copy = NETWORK_COPY[locale].hide;
  const organizationId = verifyHideToken(decodeURIComponent(token));
  const profiles = organizationId ? await organizationProfiles(organizationId).catch(() => []) : [];
  const visible = profiles.filter((profile) => profile.visibility === "visible");
  return (
    <div className="rgn">
      <div className="layout" style={{ display: "block", maxWidth: 640 }}>
        <section className="panel pad stack" style={{ margin: "40px auto" }}>
          <h1 style={{ fontSize: 28 }}>{copy.title}</h1>
          {!organizationId ? (
            <p className="sub">{copy.invalid}</p>
          ) : (
            <HideProfileForm
              token={decodeURIComponent(token)}
              body={format(copy.body, { names: (visible.length ? visible : profiles).map((profile) => profile.businessName).join(", ") || "RepGet" })}
              alreadyHidden={visible.length === 0 && profiles.length > 0}
              copy={{ button: copy.button, doneTitle: copy.doneTitle, doneBody: copy.doneBody, dashboard: copy.dashboard, invalid: copy.invalid }}
            />
          )}
        </section>
      </div>
    </div>
  );
}
