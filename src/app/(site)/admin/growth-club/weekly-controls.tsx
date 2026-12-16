"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chooseBusinessOfTheWeek, clearBusinessOfTheWeek } from "@/lib/admin/growth-club-weekly";

const FAILED = "The server did not finish this. Try again.";

/** Admin -> Growth Club: chooses the Business of the week by @handle, for this week or the next. */
export function WeeklyPickForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");
  const [next, setNext] = useState(false);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await chooseBusinessOfTheWeek(handle, note, next).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
          else {
            toast.success(`${result.data.replaced ? "Replaced" : "Chosen"} for the week of ${result.data.week}`);
            setHandle("");
            setNote("");
          }
          router.refresh();
        });
      }}
    >
      <Input className="h-8 w-40" value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@handle" aria-label="Business handle" required />
      <Input className="h-8 w-80" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why this business (shown on the page, optional)" aria-label="Public note" maxLength={300} />
      <select className="h-8 rounded-md border bg-background px-2 text-sm" aria-label="Which week" value={next ? "next" : "this"} onChange={(event) => setNext(event.target.value === "next")}>
        <option value="this">This week</option>
        <option value="next">Next week</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Choose
      </Button>
    </form>
  );
}

export function WeeklyPickClear({ week, name }: { week: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Take ${name} away as Business of the week (${week})?`)) return;
        start(async () => {
          const result = await clearBusinessOfTheWeek(week).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
          else toast.success("Taken away");
          router.refresh();
        });
      }}
    >
      Take away
    </Button>
  );
}
