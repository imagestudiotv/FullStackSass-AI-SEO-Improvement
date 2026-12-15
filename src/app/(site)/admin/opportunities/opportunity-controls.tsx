"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  markOpportunityFixed,
  regenerateOpportunity,
  runTodaysScans,
  saveOpportunitySetting,
  scanWebsiteNow,
  setOpportunitySuppressed,
  type SettingChange,
} from "@/lib/opportunities/admin-actions";

/**
 * Admin -> Website opportunities: the switches, prices and limits, and the
 * buttons on one opportunity. Every change goes through a server action
 * that checks admin access and writes the audit log.
 */

const FAILED = "The server did not finish this. Try again.";

function useSave() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run(action: () => Promise<{ ok: boolean; error?: string } | null>, done: string, onFail?: () => void) {
    start(async () => {
      const result = await action().catch(() => null);
      if (!result?.ok) {
        onFail?.();
        toast.error((result && "error" in result && result.error) || FAILED);
        return;
      }
      toast.success(done);
      router.refresh();
    });
  }
  return { pending, run };
}

/** The global switch (default off) and one kind's switch. Both ask before a change that reaches customers. */
export function SettingSwitch({
  label,
  setting,
  kind,
  checked,
  confirmOn,
  confirmOff,
}: {
  label: string;
  setting: "enabled" | "automatic" | "kind";
  kind?: string;
  checked: boolean;
  confirmOn?: string;
  confirmOff?: string;
}) {
  const [on, setOn] = useState(checked);
  const { pending, run } = useSave();

  function flip(next: boolean) {
    const question = next ? confirmOn : confirmOff;
    if (question && !window.confirm(question)) return;
    setOn(next);
    const change: SettingChange = setting !== "kind" ? { setting, value: next } : { setting, kind: kind ?? "", value: next };
    run(() => saveOpportunitySetting(change), `${label}: ${next ? "on" : "off"}`, () => setOn(!next));
  }

  return <Switch checked={on} onCheckedChange={flip} disabled={pending} aria-label={`${label}: ${on ? "on" : "off"}`} />;
}

/** A whole-number setting (websites per day, days before the first scan, cost cap in cents); empty goes back to the default. */
export function NumberSetting({
  label,
  unit,
  value,
  max,
  setting,
}: {
  label: string;
  unit: string;
  value: number;
  max: number;
  setting: "daily_limit" | "min_age" | "run_cap";
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const { pending, run } = useSave();

  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = text.trim();
        const number = trimmed === "" ? null : Number(trimmed);
        if (number !== null && (!Number.isInteger(number) || number < 0 || number > max)) {
          toast.error(`A whole number from 0 to ${max}.`);
          return;
        }
        const change: SettingChange = setting === "run_cap" ? { setting, cents: number } : { setting, value: number };
        run(() => saveOpportunitySetting(change), `${label} saved`);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}, {unit}
      </label>
      <Input id={id} type="number" min={0} max={max} step={1} value={text} onChange={(event) => setText(event.target.value)} className="h-8 w-24" />
      <span className="text-xs text-muted-foreground">{unit}</span>
      <Button type="submit" size="sm" variant="outline" disabled={pending || text === String(value)}>
        Save
      </Button>
    </form>
  );
}

/** One kind's fixed price (whole euros) and delivery days; empty price hides the price from customers. */
export function KindPriceForm({ kind, name, euros, days }: { kind: string; name: string; euros: number | null; days: number | null }) {
  const id = useId();
  const initial = { euros: euros ? String(euros) : "", days: days ? String(days) : "" };
  const [form, setForm] = useState(initial);
  const { pending, run } = useSave();
  const dirty = form.euros !== initial.euros || form.days !== initial.days;

  return (
    <form
      className="flex flex-wrap items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const toNumber = (value: string) => (value.trim() === "" ? null : Number(value.trim()));
        const price = toNumber(form.euros);
        const time = toNumber(form.days);
        if ([price, time].some((value) => value !== null && (!Number.isInteger(value) || value < 0))) {
          toast.error("Whole euros and whole days, please.");
          return;
        }
        run(() => saveOpportunitySetting({ setting: "price", kind, euros: price, days: time }), price ? `${name}: EUR ${price}` : `${name}: price hidden`);
      }}
    >
      <label htmlFor={`${id}-eur`} className="sr-only">
        Price for {name}, in euros
      </label>
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        €
      </span>
      <Input
        id={`${id}-eur`}
        type="number"
        min={0}
        step={1}
        value={form.euros}
        placeholder="hidden"
        onChange={(event) => setForm({ ...form, euros: event.target.value })}
        className="h-8 w-24"
      />
      <label htmlFor={`${id}-days`} className="sr-only">
        Delivery days for {name}
      </label>
      <Input
        id={`${id}-days`}
        type="number"
        min={0}
        step={1}
        value={form.days}
        placeholder="days"
        onChange={(event) => setForm({ ...form, days: event.target.value })}
        className="h-8 w-20"
      />
      <Button type="submit" size="sm" variant="outline" disabled={pending || !dirty}>
        Save
      </Button>
    </form>
  );
}

/** Regenerate, hide / show, mark fixed: one opportunity. */
export function RowActions({ id, suppressed, fixed, test = false, label }: { id: string; suppressed: boolean; fixed: boolean; test?: boolean; label: string }) {
  const { pending, run } = useSave();
  // A test's finding is here to be judged: it can be tested again, never shown to the customer.
  if (test)
    return (
      <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Test again: ${label}`} onClick={() => run(() => regenerateOpportunity(id), "Testing again: this website's test results are replaced in a few minutes")}>
        Test again
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`Regenerate: ${label}`}
        onClick={() => {
          if (!window.confirm("Delete this opportunity and its pictures, and look at the website again now? This costs a few screenshots and one AI call.")) return;
          run(() => regenerateOpportunity(id), "Regenerating: the new one appears here in a few minutes");
        }}
      >
        Regenerate
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`${suppressed ? "Show again" : "Hide from the customer"}: ${label}`}
        onClick={() => run(() => setOpportunitySuppressed(id, !suppressed), suppressed ? "Shown again" : "Hidden from the customer")}
      >
        {suppressed ? "Show again" : "Hide"}
      </Button>
      {fixed ? null : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          aria-label={`Mark fixed: ${label}`}
          onClick={() => {
            if (!window.confirm("Mark this as fixed? The customer no longer sees it.")) return;
            run(() => markOpportunityFixed(id), "Marked fixed");
          }}
        >
          Mark fixed
        </Button>
      )}
    </div>
  );
}

/** Today's scans without waiting for the daily job: says how many first, asks, then says what happened. */
export function RunTodayButton({ count }: { count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const websites = count === 1 ? "1 website" : `${count} websites`;

  function press() {
    if (!window.confirm(`Scan up to ${websites} now? Each takes a few screenshots and one AI call. Customers with a finding are notified by bell and by email.`)) return;
    setResult(null);
    start(async () => {
      const answer = await runTodaysScans().catch(() => null);
      const text = answer ? (answer.ok ? answer.message : answer.error) : FAILED;
      setResult({ ok: Boolean(answer?.ok), text });
      if (answer?.ok && answer.queued > 0) toast.success(text);
      else if (answer?.ok) toast(text);
      else toast.error(text);
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5">
      <Button type="button" size="sm" disabled={pending || count === 0} onClick={press}>
        {pending ? "Queueing…" : "Run today's scans now"}
      </Button>
      <p role="status" className={result ? (result.ok ? "text-sm" : "text-sm text-destructive") : "sr-only"}>
        {result?.text ?? ""}
      </p>
    </div>
  );
}

/** Looks at one website now, by its address or id. "Test only" tells nobody. */
export function ScanWebsiteForm() {
  const id = useId();
  const [website, setWebsite] = useState("");
  const { pending, run } = useSave();
  const empty = website.trim().length < 4;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => scanWebsiteNow(website, { test: true }), "Test queued: the result appears here in a few minutes. Nobody is told.");
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        Address or id
      </label>
      <Input id={id} value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="example.com" className="h-8 w-80 max-w-full text-xs" />
      <Button type="submit" size="sm" disabled={pending || empty}>
        Test only
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending || empty}
        onClick={() => {
          if (!window.confirm("Look at this website for real? If something is found, its owner gets a notice and, unless one went out this week, an email.")) return;
          run(() => scanWebsiteNow(website), "Queued: the result appears here in a few minutes");
        }}
      >
        Look now
      </Button>
      <p className="basis-full text-xs text-muted-foreground">Test only looks for every kind, also those switched off, and shows the result only here: no notice, no email. Look now is the real scan.</p>
    </form>
  );
}
