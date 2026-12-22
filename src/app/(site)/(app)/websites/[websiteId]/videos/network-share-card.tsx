"use client";

import { Check, ExternalLink, Loader2, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_SHARE_COPY, type NetworkShareCopy } from "@/lib/i18n/dec22-network-share";
import { format } from "@/lib/i18n/format";
import { shareSocialToNetwork, socialNetworkState } from "@/lib/social/network-actions";
import { shareVideoToNetwork, videoNetworkState } from "@/lib/video/network-actions";
import type { NetworkShareState } from "@/lib/video/network-share";

/**
 * "RepGet Network" as a place to publish (client, 22 Dec 2026), in Videos ->
 * Review & publish and in Social's review drawer: one click posts the video,
 * the slides, the Story or the own post on the website's own Network profile
 * (lib/video/network-share.ts). Posted once, it says so and links the post;
 * without a profile it is a short "Join RepGet Network" link.
 */
export function NetworkShareCard(props: {
  websiteId: string;
  /** A video idea (Videos) or an own social post (Social). */
  source: "video" | "social";
  sourceId: string;
  carousel?: boolean;
  /** A social post's text as it stands in the drawer. */
  body?: string;
  canEdit: boolean;
  locale: Locale;
}) {
  const load = () => (props.source === "social" ? socialNetworkState(props.websiteId, props.sourceId) : videoNetworkState(props.websiteId, props.sourceId));
  const copy = NETWORK_SHARE_COPY[props.locale] ?? NETWORK_SHARE_COPY.en;
  const [state, setState] = useState<NetworkShareState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trimmed, setTrimmed] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void load()
      .then((result) => {
        if (live && result.ok) setState(result.data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load reads only these
  }, [props.websiteId, props.sourceId, props.source]);

  if (!state) return null;

  const share = () =>
    start(async () => {
      setError(null);
      const result = await (props.source === "social" ? shareSocialToNetwork(props.websiteId, props.sourceId, props.body) : shareVideoToNetwork(props.websiteId, props.sourceId)).catch(() => null);
      if (result?.ok) {
        setTrimmed(result.data.trimmed);
        setState({ ...state, shared: { postId: result.data.postId } });
        return;
      }
      if (result && result.error === "already_shared") {
        const fresh = await load().catch(() => null);
        if (fresh?.ok) setState(fresh.data);
        return;
      }
      setError(networkShareError(copy, result ? result.error : null));
    });

  return <NetworkShareView copy={copy} state={state} carousel={Boolean(props.carousel)} canEdit={props.canEdit} pending={pending} error={error} trimmed={trimmed} onShare={share} />;
}

/** What the card shows for a known state (kept apart so it can be rendered in tests). */
export function NetworkShareView(props: {
  copy: NetworkShareCopy;
  state: NetworkShareState;
  carousel: boolean;
  canEdit: boolean;
  pending: boolean;
  error: string | null;
  trimmed: number;
  onShare: () => void;
}) {
  const { copy, state, pending, error, trimmed } = props;
  return (
    <section aria-label={copy.title} data-network-share className="mt-4 space-y-2 rounded-xl border p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Users aria-hidden="true" className="size-4 text-primary" />
        {copy.title}
      </p>
      {state.shared ? (
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-sm" role="status">
            <Check aria-hidden="true" className="size-4 text-emerald-600" />
            {copy.posted}
          </p>
          {state.shared.postId ? (
            <Link href={`/post/${state.shared.postId}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline underline-offset-2">
              {copy.view}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Link>
          ) : null}
          {trimmed > 0 ? <p className="text-xs text-muted-foreground">{format(copy.trimmed, { count: trimmed })}</p> : null}
        </div>
      ) : state.profile ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{format(copy.body, { name: state.profile.name })}</p>
          {props.carousel && !state.multiPhoto ? <p className="text-xs text-muted-foreground">{copy.firstSlideOnly}</p> : null}
          {props.canEdit ? (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={props.onShare}>
              {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Users aria-hidden="true" />}
              {pending ? copy.posting : copy.post}
            </Button>
          ) : null}
          {error ? (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {copy.joinBody}{" "}
          <Link href="/network/profile" className="font-medium text-primary underline underline-offset-2">
            {copy.join}
          </Link>
        </p>
      )}
    </section>
  );
}

/** The words for a refused post. */
export function networkShareError(copy: NetworkShareCopy, error: string | null): string {
  switch (error) {
    case "no_profile":
    case "rate":
    case "hidden":
    case "not_ready":
    case "already_shared":
    case "too_long":
      return copy.errors[error];
    default:
      return copy.errors.generic;
  }
}
