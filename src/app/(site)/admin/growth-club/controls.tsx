"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { requestClubBackfill, setClubPostRemoved, setClubProfileRemoved, setForceNofollow, setMultiPhoto, setTeamComments } from "@/lib/admin/growth-club";

/** The one switch: every Network link nofollow (Daniel, 2026-12-04). */
export function NofollowSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setForceNofollow(on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "Every Network link is now nofollow" : "Network links follow each profile's state again");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Force every Network link to nofollow
          </h2>
          <p className="text-sm text-muted-foreground">
            Off: paid plans, purchased dofollow and the RepGet badge make a profile&apos;s website link dofollow (no rel); everyone else is nofollow. On: every
            profile link in the Network is nofollow at once (Google link-scheme risk). Turning it back off restores each profile&apos;s own state.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On (all nofollow)" : "Off"}
        </label>
      </div>
    </section>
  );
}

/** Several photos per post (Daniel, 12 Dec 2026): off by default, one photo. */
export function MultiPhotoSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setMultiPhoto(on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "Posts can now carry up to 10 photos" : "Posts carry one photo again");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Up to 10 photos per post
          </h2>
          <p className="text-sm text-muted-foreground">
            On: members pick or drop up to 10 photos per post (compressed in the browser, stored as WebP with a thumbnail) and the feed shows them as a gallery with a
            lightbox; since 22 Dec 2026 up to 2 of the 10 may be videos (MP4, MOV or WebM, up to 50 MB; needs migration 0138). Off: one photo per post, as before.
            Posts already made keep their photos and videos either way. Needs migration 0117.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On (up to 10)" : "Off (one photo)"}
        </label>
      </div>
    </section>
  );
}

/** The team profiles' automatic comments on new posts (Daniel, 22 Dec 2026): off by default. */
export function TeamCommentsSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setTeamComments(on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "The team profiles now comment on new posts" : "The team profiles no longer comment by themselves");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Automatic comments from the team profiles
          </h2>
          <p className="text-sm text-muted-foreground">
            On: on every new post (not a poll, not a team profile&apos;s own post, not a business of the same account as a team profile), 1, 2 or 3 different team profiles
            (drawn at random for each post) each post one short comment written by AI, all the same day: the first 15-28 minutes after publishing, the second after 1.5-4 hours, the third after 4.4-7 hours. One AI
            call per post (Claude Opus 5.5, low effort; estimated at a few US cents, not yet measured), shown in Spending as network_team_comments. A post removed or deleted meanwhile gets nothing more;
            turning this off stops the runs under way. Needs migration 0139. Off: nothing is queued.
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

export function BackfillButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Create a Network profile for every existing website (test and broken ones are skipped), then email each workspace once with its one-click hide link (only while lifecycle emails are on)?")) return;
        start(async () => {
          const result = await requestClubBackfill().catch(() => null);
          if (result?.ok) toast.success("Queued. Profiles appear in a few minutes.");
          else toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
        });
      }}
    >
      Create profiles for existing websites
    </Button>
  );
}

export function PostRemoveButton({ postId, removed }: { postId: string; removed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant={removed ? "outline" : "destructive"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setClubPostRemoved(postId, !removed).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          router.refresh();
        })
      }
    >
      {removed ? "Restore" : "Remove"}
    </Button>
  );
}

/** Puts a profile removed from the Network (the Explore X) back, visible. */
export function ProfileRestoreButton({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setClubProfileRemoved(profileId, false).catch(() => null);
          if (result?.ok) toast.success("Profile restored: it is back in the Network.");
          else toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          router.refresh();
        })
      }
    >
      Restore
    </Button>
  );
}
