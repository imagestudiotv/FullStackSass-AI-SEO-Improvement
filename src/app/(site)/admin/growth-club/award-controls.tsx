"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { grantClubEditorialAward } from "@/lib/admin/growth-club-awards";

/** Admin -> Growth Club: "Contributor of the week" (+250 Reputation, Top Contributor), by @handle. */
export function EditorialAwardForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!window.confirm(`Name @${handle.replace(/^@/, "")} Contributor of the week? The profile earns +250 Reputation.`)) return;
        start(async () => {
          const result = await grantClubEditorialAward(handle, note).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          else {
            toast.success(`Awarded for the week of ${result.data.week}`);
            setHandle("");
            setNote("");
          }
          router.refresh();
        });
      }}
    >
      <Input className="h-8 w-40" value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@handle" aria-label="Profile handle" required />
      <Input className="h-8 w-72" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why (internal note, optional)" aria-label="Note" maxLength={500} />
      <Button type="submit" size="sm" disabled={pending}>
        Award Contributor of the week
      </Button>
    </form>
  );
}
