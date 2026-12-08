"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useEffect } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { claimAutoRetry, reportBoundaryError, sessionStore } from "@/lib/error-recovery";

/**
 * The boundary above the app's, admin's and sign-in's layouts.
 *
 * (app)/error.tsx cannot catch a failure in (app)/layout.tsx (an error.tsx
 * never wraps the layout of its own segment), so until now such a failure -
 * or one while the router moved from the admin layout into the app layout -
 * went straight to app/global-error.tsx, the last-resort page outside the
 * product. 8 Dec: "Back to app" from Admin to /dashboard?site= did that
 * "often" in Firefox, with nothing in the server logs.
 *
 * This sits inside the (site) root layout, so styles and fonts are loaded:
 * a simple RepGet frame, one automatic attempt per address (refetch and
 * render again; lib/error-recovery.ts keeps it to one a minute, so a page
 * that always fails shows this screen instead of looping), then Try again
 * and a full-page link to the dashboard. Every catch is reported to Sentry
 * with the address.
 */
export default function SiteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    const path = `${window.location.pathname}${window.location.search}`;
    reportBoundaryError("site-boundary", error, path);
    if (claimAutoRetry(sessionStore(), `rg-auto-retry:${window.location.pathname}`)) retry();
  }, [error, retry]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-12 text-foreground">
      <BrandLogo height={28} className="mb-8" />
      <div className="flex w-full max-w-md flex-col items-center rounded-xl border bg-card px-6 py-10 text-center" role="alert">
        <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-danger-soft">
          <AlertTriangle className="size-5 text-danger" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold">This page could not be loaded</h1>
        {/* Never error.message: it is written for a log. The digest is what support can look up. */}
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Trying again usually works.
          {error.digest ? ` If it keeps happening, quote reference ${error.digest} to support.` : " If it keeps happening, please contact support."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => retry()}>
            <RotateCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
          <Button variant="outline" asChild>
            {/* A full document load: the client router is part of what may have failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/dashboard">Go to dashboard</a>
          </Button>
        </div>
      </div>
    </main>
  );
}
