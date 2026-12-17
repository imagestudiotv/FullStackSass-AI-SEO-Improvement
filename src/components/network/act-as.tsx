"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { switchActingProfileAction } from "@/lib/club/actions";
import type { NetworkDec8Copy } from "@/lib/i18n/network-dec8";

import { Icon } from "./icon";
import { showToast } from "./profile-toast";

/** "Act as {name}" on another of the member's own profiles' pages: the Network menu's switcher (menu.tsx), in place. */
export function ActAsButton({ profileId, name, label, copy }: { profileId: string; name: string; label: string; copy: NetworkDec8Copy["switcher"] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await switchActingProfileAction(profileId).catch(() => null);
          if (!result?.ok) return showToast(copy.failed, "error");
          showToast(copy.switched.replace("{name}", name));
          router.refresh();
        })
      }
    >
      <Icon name="user" className="sm" /> {label}
    </button>
  );
}
