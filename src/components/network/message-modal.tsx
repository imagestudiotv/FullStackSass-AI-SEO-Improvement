// STUB - replaced at integration (the profile stream owns src/components/network/message-modal.tsx; contract in net-gap-contract.md).
"use client";

import Link from "next/link";

import { messagesPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";

import { Icon } from "./icon";

/** Until the profile stream's message modal lands: the post card's Message, as a link to the conversation. */
export function MessageButton(props: { handle: string; name: string; logoUrl: string | null; locale: Locale; className?: string; label?: string }) {
  const copy = NETWORK_COPY[props.locale].feed;
  const title = copy.messageTo.replace("{name}", props.name);
  return (
    <Link className={props.className ?? "post-message"} href={messagesPath(props.handle)} title={title} aria-label={title}>
      <Icon name="messages" />
      <span>{props.label ?? copy.message}</span>
    </Link>
  );
}
