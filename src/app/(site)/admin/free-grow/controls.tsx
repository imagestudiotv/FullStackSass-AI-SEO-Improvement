"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { giveFreeGrow, searchFreeGrow, setGrowWeeksLimit, setNetworkPoints, stopFreeGrow, type GrantCandidate } from "@/lib/admin/free-grow";
import { GIFT_DAYS_MAX, GROW_WEEKS_MAX } from "@/lib/plans/grant-rules";

const FAILED = "The server did not finish this. Reload the page to see what is saved, then try again.";
const PERIODS = [7, 14, 30, 90];

/** Search, choose, days and a note; the period starts with the last button. */
export function GiveForm() {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<GrantCandidate[] | null>(null);
  const [chosen, setChosen] = useState<GrantCandidate | null>(null);
  const [days, setDays] = useState("30");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const whole = Number(days);
  const valid = Number.isInteger(whole) && whole >= 1 && whole <= GIFT_DAYS_MAX;

  function search(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setChosen(null);
    start(async () => {
      const result = await searchFreeGrow(query).catch(() => null);
      if (!result?.ok) {
        setFound(null);
        setError(result?.error ?? FAILED);
        return;
      }
      setFound(result.data);
    });
  }

  function give() {
    if (!chosen) return;
    setError(null);
    start(async () => {
      const result = await giveFreeGrow({ websiteId: chosen.id, days: whole, note }).catch(() => null);
      if (!result?.ok) {
        setError(result?.error ?? FAILED);
        return;
      }
      toast.success(`Grow is on for ${result.data.domain} until ${result.data.endsAt.slice(0, 10)}`);
      setChosen(null);
      setFound(null);
      setQuery("");
      setNote("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4 px-4 py-4 sm:px-5">
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5 sm:max-w-md">
          <label htmlFor={`${id}-q`} className="block text-sm font-medium">
            Website or business
          </label>
          <Input id={`${id}-q`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="example.com" autoComplete="off" />
        </div>
        <Button type="submit" variant="outline" disabled={pending || query.trim().length < 2}>
          {pending && !chosen ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />}
          Search
        </Button>
      </form>

      {found && !chosen ? (
        found.length ? (
          <ul className="divide-y rounded-lg border" aria-label="Websites found">
            {found.map((site) => (
              <li key={site.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <b className="font-medium">{site.domain}</b>
                  <span className="text-muted-foreground"> · {site.name && site.name !== site.domain ? `${site.name} · ` : ""}{site.workspace}</span>
                  {site.blocked ? <span className="block text-muted-foreground">{site.blocked}</span> : null}
                </span>
                {site.blocked ? null : (
                  <Button type="button" size="sm" variant="outline" onClick={() => setChosen(site)}>
                    Choose
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No website matches.</p>
        )
      ) : null}

      {chosen ? (
        <div className="space-y-4 rounded-lg border p-4">
          <p className="text-sm">
            <b className="font-semibold">{chosen.domain}</b>{" "}
            <button type="button" className="ml-2 text-primary underline underline-offset-2" onClick={() => setChosen(null)}>
              Change
            </button>
          </p>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="space-y-1.5">
              <label htmlFor={`${id}-d`} className="block text-sm font-medium">
                Days of Grow
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Input id={`${id}-d`} type="number" min={1} max={GIFT_DAYS_MAX} step={1} value={days} onChange={(event) => setDays(event.target.value)} className="w-24" />
                {PERIODS.map((period) => (
                  <Button key={period} type="button" size="sm" variant={whole === period ? "secondary" : "ghost"} aria-pressed={whole === period} onClick={() => setDays(String(period))}>
                    {period}
                  </Button>
                ))}
              </div>
            </div>
            <div className="min-w-56 flex-1 space-y-1.5">
              <label htmlFor={`${id}-n`} className="block text-sm font-medium">
                Note, only for administrators
              </label>
              <Input id={`${id}-n`} value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
            </div>
          </div>
          <Button type="button" onClick={give} disabled={pending || !valid}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {valid ? `Give Grow for ${whole} ${whole === 1 ? "day" : "days"}` : "Give Grow"}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function StopButton({ id, domain, points }: { id: string; domain: string; points: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function stop() {
    if (!window.confirm(`Stop free Grow for ${domain} now? Its tools lock at once.${points ? " The points it cost do not come back." : ""}`)) return;
    start(async () => {
      const result = await stopFreeGrow(id).catch(() => null);
      if (!result?.ok) toast.error(result?.error ?? FAILED);
      else toast.success(`Stopped for ${result.data.domain}`);
      router.refresh();
    });
  }
  return (
    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={stop} aria-label={`Stop for ${domain}`}>
      Stop
    </Button>
  );
}

export function LimitForm({ limit, used }: { limit: number; used: number }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(String(limit));
  const [pending, start] = useTransition();
  function save(event: FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await setGrowWeeksLimit(Number(value)).catch(() => null);
      if (!result?.ok) return void toast.error(result?.error ?? FAILED);
      toast.success(`The limit is now ${result.data.limit} weeks a month`);
      router.refresh();
    });
  }
  return (
    <form onSubmit={save} className="flex flex-wrap items-end gap-3 px-4 py-4 sm:px-5">
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium">
          Weeks of Grow a month, all members together
        </label>
        <Input id={id} type="number" min={0} max={GROW_WEEKS_MAX} step={1} value={value} onChange={(event) => setValue(event.target.value)} className="w-32" />
      </div>
      <Button type="submit" disabled={pending || value.trim() === "" || value === String(limit)}>
        Save limit
      </Button>
      <p className="w-full text-xs text-muted-foreground">
        A week costs 1, a month 4. Members keep their points when it is used up ({used} so far) and can use them from the 1st of the next month. 0 stops it.
      </p>
    </form>
  );
}

export function PointsSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setNetworkPoints(on).catch(() => null);
      if (!result?.ok) toast.error(result?.error ?? FAILED);
      else toast.success(result.data.enabled ? "Network points are on" : "Network points are off");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 max-w-3xl space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Network points
          </h2>
          <p className="text-sm text-muted-foreground">
            On: members see their points and earn them, new Network members choose Free or Business Pro, and a website without a plan keeps its dashboard with the tools locked. Off: none of this is shown and nothing is earned. Points already earned stay, and free
            periods run to their end.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}
