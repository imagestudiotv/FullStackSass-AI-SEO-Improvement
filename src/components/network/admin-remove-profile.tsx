"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { setClubProfileRemoved } from "@/lib/admin/growth-club";

import { Icon } from "./icon";

/**
 * The administrators' X on a directory card (Daniel, 2026-12-08: "an
 * option on this page to cancel any website from the directory with one X
 * easier, if we find some spammy insertions"). One confirm, then the
 * profile is removed from the Network (lib/club/profiles.ts
 * removeClubProfile) with an Undo in the toast; Restore also lives in
 * Admin -> Growth Club. Rendered only for administrators; the action checks
 * again (requireAdmin). Admin words are English, like the admin pages.
 */
export function AdminRemoveProfileButton({ profileId, name }: { profileId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const change = (removed: boolean) =>
    start(async () => {
      const result = await setClubProfileRemoved(profileId, removed).catch(() => null);
      if (!result?.ok) {
        toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
        return;
      }
      if (removed) toast.success(`${name} was removed from the Network.`, { action: { label: "Undo", onClick: () => change(false) } });
      else toast.success(`${name} is back in the Network.`);
      router.refresh();
    });
  return (
    <button
      type="button"
      className="admin-remove-profile"
      title="Remove from the Network (administrators)"
      aria-label={`Remove ${name} from the Network`}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Remove ${name} from the Network? It disappears from every list, the feed and its profile page. You can restore it in Admin -> Growth Club.`)) return;
        change(true);
      }}
    >
      <Icon name="close" className="sm" />
    </button>
  );
}
