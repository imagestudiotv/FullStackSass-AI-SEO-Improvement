"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { removeConnectionAction, requestConnectionAction, respondConnectionAction } from "@/lib/club/connection-actions";
import type { ConnectionMark } from "@/lib/club/connection-rules";
import type { Dec17NetworkCopy } from "@/lib/i18n/dec17-network";

import { Icon } from "./icon";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";
import { ShellIcon } from "./shell-icon";

/**
 * Connect (16 Dec 2026 design: an introduction's "Connect", the profile's
 * "Let's work together", Discovery's requests): ask, take the request back,
 * accept or decline one received, or end the connection. The server decides
 * everything again (lib/club/business-connections.ts).
 */
export function ConnectButton({
  profileId,
  name,
  initial,
  copy,
  signInHref,
  className = "btn sm",
  link = false,
}: {
  profileId: string;
  name: string;
  initial: ConnectionMark;
  copy: Dec17NetworkCopy["connect"];
  /** Null when signed in. */
  signInHref: string | null;
  className?: string;
  /** Drawn as a link among links: "Connect" with the arrow after it. */
  link?: boolean;
}) {
  const router = useRouter();
  const [mark, setMark] = useState(initial);
  const [pending, start] = useTransition();
  const words = (text: string) => text.replace("{name}", name);

  const run = (work: () => ReturnType<typeof requestConnectionAction>, toastFor: (state: ConnectionMark["state"]) => string) => {
    if (signInHref) return askToJoin(signInHref);
    start(async () => {
      const result = await work().catch(() => null);
      if (result?.ok) {
        setMark(result.mark);
        showToast(words(toastFor(result.mark.state)));
        return;
      }
      const error = result?.error;
      if (error === "signin") return router.push("/sign-in");
      const text =
        error === "declined" ? copy.errorDeclined : error === "limit" ? copy.errorLimit : error === "no_profile" ? copy.errorProfile : error === "not_found" ? copy.errorGone : copy.failed;
      showToast(words(text), "error");
    });
  };

  if (mark.state === "received" && mark.id) {
    const id = mark.id;
    return (
      <span className="n17-connect-answer">
        <button type="button" className={className} disabled={pending} onClick={() => run(() => respondConnectionAction(id, true), () => copy.acceptedToast)}>
          <ShellIcon name="check" className="sm" /> {copy.accept}
        </button>
        <button type="button" className={className} disabled={pending} onClick={() => run(() => respondConnectionAction(id, false), () => copy.declinedToast)}>
          {copy.decline}
        </button>
      </span>
    );
  }
  if ((mark.state === "sent" || mark.state === "connected") && mark.id) {
    const id = mark.id;
    const connected = mark.state === "connected";
    const title = connected ? copy.remove : copy.takeBack;
    return (
      <button
        type="button"
        className={`${className} on`}
        disabled={pending}
        title={title}
        aria-label={`${connected ? copy.connected : copy.sent}: ${title}`}
        onClick={() => {
          if (connected && !window.confirm(words(copy.removeAsk))) return;
          run(() => removeConnectionAction(id), () => (connected ? copy.removedToast : copy.takenBackToast));
        }}
      >
        <ShellIcon name={connected ? "check" : "clock"} className="sm" /> {connected ? copy.connected : copy.sent}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() => run(() => requestConnectionAction(profileId), (state) => (state === "connected" ? copy.acceptedToast : copy.sentToast))}
    >
      {link ? (
        <>
          {copy.connect} <Icon name="arrow" className="sm" />
        </>
      ) : (
        <>
          <ShellIcon name="handshake" className="sm" /> {copy.connect}
        </>
      )}
    </button>
  );
}
