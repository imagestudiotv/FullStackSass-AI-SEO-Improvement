"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setServiceLimit } from "@/lib/admin/spending";
import type { ServiceId } from "@/lib/spending/services";

const typed = (value: number | null) => (value === null ? "" : value.toFixed(2).replace(/\.00$/, ""));

/** The daily and the monthly limit of one service, saved together. */
export function LimitForm({ service, name, daily, monthly, disabled }: { service: ServiceId; name: string; daily: number | null; monthly: number | null; disabled: boolean }) {
  const id = useId();
  const router = useRouter();
  const [values, setValues] = useState({ daily: typed(daily), monthly: typed(monthly) });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const unchanged = values.daily.trim() === typed(daily) && values.monthly.trim() === typed(monthly);

  function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await setServiceLimit({ service, ...values }).catch(() => null);
      if (!result?.ok) {
        setError(result && !result.ok ? result.error : "The server did not finish this. Reload the page to see what is saved, then try again.");
        return;
      }
      toast.success(`${name}: limits saved`);
      router.refresh();
    });
  }

  const field = (key: "daily" | "monthly", label: string) => (
    <div className="min-w-0 flex-1 basis-28 space-y-1">
      <Label htmlFor={`${id}-${key}`} className="text-xs">
        {label}
      </Label>
      <Input
        id={`${id}-${key}`}
        inputMode="decimal"
        autoComplete="off"
        placeholder="No limit"
        value={values[key]}
        onChange={(event) => {
          setValues((current) => ({ ...current, [key]: event.target.value }));
          setError(null);
        }}
        disabled={disabled || pending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        {field("daily", "Daily limit (USD)")}
        {field("monthly", "Monthly limit (USD)")}
        <Button type="submit" variant="outline" disabled={disabled || pending || unchanged} aria-label={`Save the limits of ${name}`}>
          {pending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {pending ? "Saving" : "Save"}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
