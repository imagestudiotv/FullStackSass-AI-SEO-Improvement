"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { checkBadgeAction, verifyDomainAction } from "@/lib/club/engage-actions";
import { VERIFY_FILE_PATH, VERIFY_META_NAME } from "@/lib/club/engage-config";
import type { EngageCopy } from "@/lib/i18n/network-engage";

import { CopyField } from "./engage-buttons";
import { EngageIcon } from "./engage-icon";

/**
 * The ownership proof (design verifyModal, made real): the three methods
 * with this profile's token, and the button that runs the server-side check
 * (DNS TXT lookup, homepage meta tag, or the file at the site's root).
 */

type Method = "dns" | "meta" | "file";
export type VerifyCopy = EngageCopy["verify"] & { generic: string; signin: string; copied: string };

export function VerifyMethods({ profileId, domain, token, verified, copy }: { profileId: string; domain: string; token: string; verified: boolean; copy: VerifyCopy }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("dns");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const code =
    method === "dns"
      ? `${copy.type}: TXT\n${copy.host}: @\n${copy.value}: ${token}`
      : method === "meta"
        ? `<meta name="${VERIFY_META_NAME}" content="${token}">`
        : `${copy.fileName}: ${VERIFY_FILE_PATH.slice(1)}\n${copy.content}: ${token}`;
  return (
    <div className="verify-methods">
      <div className="row" style={{ marginBottom: 15 }}>
        <EngageIcon name="globe" className="lg" />
        <b>{domain}</b>
        {verified ? <span className="chip green">{copy.verified}</span> : null}
      </div>
      <div className="pills" style={{ marginBottom: 15 }} role="tablist">
        {(["dns", "meta", "file"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={method === value}
            className={`pill ${method === value ? "active" : ""}`.trim()}
            onClick={() => {
              setMethod(value);
              setResult(null);
            }}
          >
            {copy.methods[value]}
          </button>
        ))}
      </div>
      <p className="sub small" style={{ marginBottom: 12 }}>
        {copy.instructions[method]}
      </p>
      <CopyField value={method === "meta" ? code : token} display={code} label={copy.methods[method]} copyLabel={copy.copyCode} copiedLabel={copy.copied} multiline />
      <div className="row" style={{ marginTop: 16 }}>
        <button
          type="button"
          className="btn primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const response = await verifyDomainAction(method, profileId).catch(() => null);
              if (!response) setResult({ ok: false, text: copy.generic });
              else if (response.ok) {
                setResult(response.verified ? { ok: true, text: copy.success } : { ok: false, text: copy.failed[method] });
                router.refresh();
              } else {
                setResult({ ok: false, text: copy.errors[response.error as keyof VerifyCopy["errors"]] ?? copy.generic });
              }
            })
          }
        >
          <EngageIcon name="shield" /> {pending ? copy.checking : copy.check}
        </button>
      </div>
      {result ? (
        <p className={result.ok ? "rgn-ok" : "rgn-error"} role="status" style={{ marginTop: 10 }}>
          {result.text}
        </p>
      ) : null}
      <div className="notice" style={{ marginTop: 16 }}>
        <EngageIcon name="shield" />
        <span>{copy.notice}</span>
      </div>
    </div>
  );
}

export function BadgeCheckButton({ profileId, copy }: { profileId: string; copy: VerifyCopy }) {
  const router = useRouter();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className="btn soft full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            // A server failure shows the generic note, never the whole-page error.
            const response = await checkBadgeAction(profileId).catch(() => null);
            if (!response) setNote({ ok: false, text: copy.generic });
            else if (response.ok) {
              setNote(response.found ? { ok: true, text: copy.badgeOk } : { ok: false, text: copy.badgeMissing });
              router.refresh();
            } else setNote({ ok: false, text: copy.errors[response.error as keyof VerifyCopy["errors"]] ?? copy.generic });
          })
        }
      >
        <EngageIcon name="refresh" /> {copy.checkBadge}
      </button>
      {note ? (
        <p className={note.ok ? "rgn-ok" : "rgn-error"} role="status">
          {note.text}
        </p>
      ) : null}
    </>
  );
}
