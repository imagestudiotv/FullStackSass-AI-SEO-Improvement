"use client";

import { useState } from "react";

import { passportSvg, type PassportFacts } from "@/lib/club/passport";

import { showToast } from "./profile-toast";
import { ShellIcon } from "./shell-icon";

/** The logo's edge in the file: twice its size on the card. */
const LOGO_EDGE = 168;

/** The logo drawn into the file, or null when it does not load or its server does not allow it. */
async function logoData(url: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const scale = Math.min(LOGO_EDGE / img.naturalWidth, LOGO_EDGE / img.naturalHeight);
    const [width, height] = [img.naturalWidth * scale, img.naturalHeight * scale];
    const canvas = document.createElement("canvas");
    canvas.width = LOGO_EDGE;
    canvas.height = LOGO_EDGE;
    canvas.getContext("2d")?.drawImage(img, (LOGO_EDGE - width) / 2, (LOGO_EDGE - height) / 2, width, height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/** "Passport" on a profile (16 Dec 2026 design data-passport): downloads the business passport as an SVG picture. */
export function PassportButton({
  facts,
  logoUrl,
  label,
  copy,
  className,
}: {
  facts: Omit<PassportFacts, "logo">;
  logoUrl: string | null;
  label: string;
  copy: { title: string; done: string; failed: string };
  className: string;
}) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const svg = passportSvg({ ...facts, logo: logoUrl ? await logoData(logoUrl) : null });
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${facts.handle}-business-passport.svg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(copy.done);
    } catch (error) {
      console.error("[club] the business passport could not be made", error);
      showToast(copy.failed, "error");
    }
    setBusy(false);
  };
  return (
    <button type="button" className={className} title={copy.title} disabled={busy} onClick={download}>
      <ShellIcon name="passport" /> <span>{label}</span>
    </button>
  );
}
