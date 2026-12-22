"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NativeLikeSelect } from "@/components/ui/native-like-select";
import { Switch } from "@/components/ui/switch";
import { LOCALE_NAMES, LOCALES } from "@/lib/i18n/config";
import { runMonthlyBannersNow, sendMonthlyBannerTest, setMonthlyBanner } from "@/lib/monthly-banner/admin";

/** "Monthly banner and email": asks before turning it on (customers get the email from then on), not before off. */
export function MonthlyBannerSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const id = useId();
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();

  function change(next: boolean) {
    if (next && !window.confirm("Turn the monthly banner and email on? On the 1st of each month every active website gets its banner and an email.")) return;
    setOn(next);
    start(async () => {
      const result = await setMonthlyBanner(next).catch(() => null);
      if (!result?.ok) {
        setOn(!next);
        toast.error("The server did not finish this. Try again.");
        return;
      }
      toast.success(next ? "Monthly banner and email are on" : "Monthly banner and email are off");
      router.refresh();
    });
  }

  return (
    <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-medium">
          Monthly banner and email {on ? "are on" : "are off"}
        </p>
        <p id={`${id}-help`} className="mt-0.5 text-sm text-muted-foreground">
          While off, nothing is made and nothing is sent. Once on, the next 1st of the month makes one banner per active website and emails its owner
          (a tips email: it respects their email settings and carries the unsubscribe link). Never two for the same website and month.
        </p>
      </div>
      <Switch checked={on} onCheckedChange={change} disabled={pending} aria-labelledby={`${id}-label`} aria-describedby={`${id}-help`} />
    </div>
  );
}

/** The preview of any website's banner, the test email to oneself and "Make this month's banners now". */
export function MonthlyBannerTools({ websites, enabled }: { websites: { id: string; domain: string }[]; enabled: boolean }) {
  const router = useRouter();
  const [site, setSite] = useState(websites[0]?.id ?? "");
  const [language, setLanguage] = useState("en");
  const [shown, setShown] = useState<{ site: string; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const preview = (size: "wide" | "square") => (shown ? `/api/monthly-banners/preview?site=${encodeURIComponent(shown.site)}&size=${size}&v=${shown.at}` : "");

  function test() {
    start(async () => {
      const result = await sendMonthlyBannerTest(site, language).catch(() => null);
      if (!result) toast.error("The server did not finish this. Try again.");
      else if (!result.ok) toast.error(result.error);
      else toast.success(`Test sent to ${result.data.to}`);
    });
  }

  function runNow() {
    if (!window.confirm("Make this month's missing banners now and email their owners?")) return;
    start(async () => {
      const result = await runMonthlyBannersNow().catch(() => null);
      if (!result) toast.error("The server did not finish this. Try again.");
      else if (!result.ok) toast.error(result.error);
      else if (result.data.queued + result.data.emails === 0) toast.success("Every eligible website has this month's banner and its email.");
      else toast.success(`Queued: ${result.data.queued} banners, ${result.data.emails} emails still owed`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Website</span>
          <NativeLikeSelect value={site} onChange={(event) => setSite(event.target.value)} aria-label="Website">
            {websites.map((item) => (
              <option key={item.id} value={item.id}>
                {item.domain}
              </option>
            ))}
          </NativeLikeSelect>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Email language</span>
          <NativeLikeSelect value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Email language">
            {LOCALES.map((locale) => (
              <option key={locale} value={locale}>
                {LOCALE_NAMES[locale]}
              </option>
            ))}
          </NativeLikeSelect>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={!site}
          onClick={() => {
            setFailed(false);
            setShown({ site, at: Date.now() });
          }}
        >
          Show the preview
        </Button>
        <Button type="button" variant="outline" disabled={!site || pending} onClick={test}>
          Send a test to me
        </Button>
        <Button type="button" disabled={!enabled || pending} onClick={runNow} title={enabled ? undefined : "Switch it on first"}>
          Make this month&apos;s banners now
        </Button>
      </div>
      {shown ? (
        failed ? (
          <p className="text-sm text-muted-foreground">This website would get no banner now: it has no name, or no usable words were found on its homepage.</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[minmax(0,16fr)_minmax(0,9fr)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- a generated PNG from our own route */}
            <img src={preview("wide")} alt="Preview, 1200 x 675" width={1200} height={675} className="h-auto w-full rounded-lg border" onError={() => setFailed(true)} />
            {/* eslint-disable-next-line @next/next/no-img-element -- a generated PNG from our own route */}
            <img src={preview("square")} alt="Preview, 1080 x 1080" width={1080} height={1080} className="h-auto w-full max-w-sm rounded-lg border" />
          </div>
        )
      ) : null}
    </div>
  );
}
