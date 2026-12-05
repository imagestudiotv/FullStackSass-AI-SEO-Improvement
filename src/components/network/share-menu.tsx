// STUB - replaced at integration (the feed stream owns share-menu.tsx; this keeps the contract's signature only).
"use client";

import { useState } from "react";

import type { Locale } from "@/lib/i18n/config";

import { Icon } from "./icon";

const LABELS: Record<Locale, { share: string; copied: string }> = {
  en: { share: "Share", copied: "Link copied" },
  es: { share: "Compartir", copied: "Enlace copiado" },
  fr: { share: "Partager", copied: "Lien copié" },
  it: { share: "Condividi", copied: "Link copiato" },
  de: { share: "Teilen", copied: "Link kopiert" },
  ro: { share: "Distribuiți", copied: "Link copiat" },
};

export function ShareMenu(props: { url: string; title: string; text: string; kind: "post" | "profile"; name: string; handle: string; locale: Locale }) {
  const labels = LABELS[props.locale];
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={props.kind === "profile" ? "btn profile-share-btn" : "post-action"}
      onClick={async () => {
        const url = new URL(props.url, window.location.origin).toString();
        if (navigator.share) {
          await navigator.share({ title: props.title, text: props.text, url }).catch(() => undefined);
          return;
        }
        await navigator.clipboard?.writeText(url).catch(() => undefined);
        setCopied(true);
      }}
    >
      <Icon name="share" /> <span>{copied ? labels.copied : labels.share}</span>
    </button>
  );
}
