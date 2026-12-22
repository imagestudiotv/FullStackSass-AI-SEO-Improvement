"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setSocialFormatSwitch } from "@/lib/admin/social-formats";
import { PINTEREST_ALT_CONTROL_KEY, SOCIAL_FORMATS_CONTROL_KEY, type SocialFormatControlKey } from "@/lib/social/capabilities";

/** What each switch does, as the administrator reads it before turning it on. */
export const FORMAT_SWITCH_TEXT: Record<SocialFormatControlKey, { title: string; body: string }> = {
  [SOCIAL_FORMATS_CONTROL_KEY]: {
    title: "New slide and video platforms",
    body:
      "When on, slides (carousels) go to Instagram, Facebook, Pinterest (one carousel Pin of the first 5, to the board), LinkedIn (up to 10 pictures), Threads (up to 10), X (4 a post, the rest as a reply thread, each post paid as X posts are), Bluesky (the first 4) and YouTube (a slideshow Short, 3 seconds a slide, with the post's music, made on the render machine) - and no longer to TikTok. Videos can also go to Threads and Bluesky. Off, everything is sent as before.",
  },
  [PINTEREST_ALT_CONTROL_KEY]: {
    title: "Pinterest alt text and boards in Review & publish",
    body:
      "When on, a Pin is sent with its alt text - written by the AI with the caption, at most 500 characters, editable in Review & publish - and the window shows the board picker for the connected Pinterest account. Off, Pins are sent with their title as alt text, as before.",
  },
};

/** One of the two switches of 2026-12-12 (lib/admin/social-formats.ts), both off until turned on here. */
export function FormatSwitch({ controlKey, enabled, changed }: { controlKey: SocialFormatControlKey; enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const text = FORMAT_SWITCH_TEXT[controlKey];

  function toggle(on: boolean) {
    start(async () => {
      const result = await setSocialFormatSwitch(controlKey, on).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) toast.error(result.error);
      else toast.success(`${text.title}: ${result.data.enabled ? "on" : "off"}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0 space-y-1">
        <h3 id={`${id}-heading`} className="font-medium">
          {text.title}
        </h3>
        <p className="text-sm text-muted-foreground">{text.body}</p>
        <p className="text-xs text-muted-foreground">{changed}</p>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
        {enabled ? "On" : "Off"}
      </label>
    </div>
  );
}
