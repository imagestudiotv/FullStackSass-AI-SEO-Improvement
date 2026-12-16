"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { toggleSaveAction } from "@/lib/club/engage-actions";

import { EngageIcon } from "./engage-icon";
import { askToJoin } from "./shell-events";

/** The design's icon-only "Save profile" (aBtn save-profile: .iconbtn, "on" when saved), and the search's "Save opportunity" (a post: `target`). */
export function SaveIconButton({ profileId, target = "profile", initialOn, labels, signInHref }: { profileId: string; target?: "profile" | "post"; initialOn: boolean; labels: { save: string; saved: string }; signInHref: string | null }) {
  const router = useRouter();
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`iconbtn ${on ? "on" : ""}`.trim()}
      aria-pressed={on}
      title={on ? labels.saved : labels.save}
      aria-label={labels.save}
      disabled={pending}
      onClick={() => {
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await toggleSaveAction(target, profileId);
          if (result.ok) setOn(result.on);
          else if (result.error === "signin") router.push("/sign-in");
        });
      }}
    >
      <EngageIcon name="bookmark" />
    </button>
  );
}
