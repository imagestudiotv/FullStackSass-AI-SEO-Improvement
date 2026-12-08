"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { reloadOnceForChunkError, reportCaughtError } from "@/lib/client-errors";
import { localePath, splitLocale } from "@/lib/i18n/config";
import { SITE_ERROR_COPY } from "@/lib/i18n/site-error";

/**
 * The public site's error screen, inside its header and footer
 * (app/(marketing)/error.tsx, app/(localized)/[locale]/error.tsx): the page
 * failed, the site did not, so the visitor keeps the menu, the footer and
 * a way on - instead of the bare last-resort screen (app/global-error.tsx).
 *
 * A page left open across a deploy reloads itself once (lib/client-errors.ts);
 * every error is reported to Sentry first. The language is the address's,
 * as on the not-found page. Never error.message: the digest is what support
 * needs.
 */
export function SiteErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  const pathname = usePathname() ?? "/";
  const { locale } = splitLocale(pathname);
  const t = SITE_ERROR_COPY[locale];
  const [reloading, setReloading] = useState(false);
  const digest = error && typeof error === "object" && typeof (error as { digest?: unknown }).digest === "string" ? (error as { digest: string }).digest : null;

  useEffect(() => {
    reportCaughtError(error);
    console.error("[site] page error", error);
    if (reloadOnceForChunkError(error)) setReloading(true);
  }, [error]);

  return (
    <section role="alert" className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center sm:py-28">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        {reloading ? (
          <RefreshCw className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <AlertTriangle className="size-6 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{reloading ? t.reloading : t.title}</h1>
      {reloading ? null : (
        <>
          <p className="mt-3 max-w-md text-muted-foreground">
            {t.message}
            {digest ? (
              <>
                {" "}
                {t.reference.split("{ref}")[0]}
                <code className="rounded bg-muted px-1 py-0.5 text-sm">{digest}</code>
                {t.reference.split("{ref}")[1]}
              </>
            ) : null}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button onClick={() => retry()}>
              <RefreshCw className="size-4" aria-hidden="true" />
              {t.retry}
            </Button>
            {/* A full load, not the router: the router may be what failed. */}
            <Button asChild variant="outline">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href={localePath(locale, "/")}>{t.home}</a>
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
