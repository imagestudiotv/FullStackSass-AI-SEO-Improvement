"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { SOCIAL_REL } from "@/lib/club/links";
import { saveSocialsAction } from "@/lib/club/profile-actions";
import { SOCIAL_PLATFORMS, type SocialKey, type Socials } from "@/lib/club/socials";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { Icon } from "./icon";
import { Modal } from "./modal";
import { showToast } from "./profile-toast";

/**
 * The profile's Socials card and "Edit social profiles" modal (the design's
 * profileSocialCard, socialLogo, editSocials): branded buttons for the nine
 * platforms, links marked SOCIAL_REL - followed on RepGet's own profiles
 * (lib/club/links.ts profileOtherLinkRel; the page passes `rel`).
 */

// The design's socialLogo marks: static markup, never user input.
const LOGOS: Record<SocialKey, string> = {
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9h4v12H3zm2-6a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 5 3zm4.5 6H13v1.7c.8-1.3 2.1-2 3.8-2 3 0 4.7 2 4.7 5.3v7h-4v-6.2c0-1.7-.7-2.7-2.1-2.7S13 13.2 13 14.8V21H9.5z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 22v-9h3l.5-3.5H14v-2c0-1 .3-1.7 1.8-1.7h2V2.6C17 2.4 15.8 2.3 15 2.3c-3.3 0-5.3 2-5.3 5.5v1.7H7V13h2.7v9z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 3h4l12 18h-4zM20 3 4 21"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="5" width="20" height="14" rx="5"/><path fill="#d90016" d="m10 8 6 4-6 4z"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M14 3v12a4 4 0 1 1-4-4M14 3c1 4 4 6 7 6"/></svg>',
  pinterest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m7 22 4-13M9 17c3 2 8-1 8-6 0-5-7-7-10-3-2 2-2 5 0 7"/></svg>',
  threads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 7C15 2 5 2 4 11s5 12 11 9c5-3 5-10-1-11s-8 7-3 7c5 0 6-7 3-10"/></svg>',
  bluesky: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.3 4.3C8.6 6 11 9.5 12 11.4c1-1.9 3.4-5.4 5.7-7.1 1.6-1.2 4.3-2.2 4.3.9 0 .6-.4 5.2-.6 5.9-.7 2.6-3.3 3.2-5.6 2.8 4 .7 5 3 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.1-.4-.1.4c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.2-1.2-4.5 2.8-5.2-2.3.4-4.9-.2-5.6-2.8C2.4 10.4 2 5.8 2 5.2c0-3.1 2.7-2.1 4.3-.9z"/></svg>',
};

function SocialLogo({ platform }: { platform: SocialKey }) {
  return <span style={{ display: "contents" }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGOS[platform] }} />;
}

export type SocialsCopy = ProfileCopy["socials"] & { close: string; cancel: string; generic: string };

export function SocialCard({ profileId, socials, owner, copy, rel = SOCIAL_REL }: { profileId: string; socials: Socials; owner: boolean; copy: SocialsCopy; rel?: string }) {
  const [editing, setEditing] = useState(false);
  const links = SOCIAL_PLATFORMS.filter((platform) => socials[platform.key]);
  return (
    <div className="panel rightcard profile-social-card">
      <div className="section-head">
        <h3>{copy.title}</h3>
        {owner ? (
          <button type="button" className="textlink" onClick={() => setEditing(true)}>
            <Icon name="edit" className="sm" /> {copy.edit}
          </button>
        ) : null}
      </div>
      {links.length ? (
        <div className="profile-social-buttons">
          {links.map((platform) => (
            <a
              key={platform.key}
              className={`profile-social-btn social-${platform.key}`}
              href={socials[platform.key]}
              target="_blank"
              rel={rel}
              aria-label={format(copy.profileAria, { label: platform.label })}
            >
              <SocialLogo platform={platform.key} />
              <span>{platform.label}</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="muted small">{owner ? copy.emptyOwn : copy.empty}</p>
      )}
      {editing ? <EditSocialsModal profileId={profileId} socials={socials} copy={copy} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function EditSocialsModal({ profileId, socials, copy, onClose }: { profileId: string; socials: Socials; copy: SocialsCopy; onClose: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(SOCIAL_PLATFORMS.map((platform) => [platform.key, socials[platform.key] ?? ""])));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title={copy.modalTitle} sub={copy.sub} size="wide" closeLabel={copy.close} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          start(async () => {
            const result = await saveSocialsAction(profileId, values).catch(() => null);
            if (result?.ok) {
              showToast(copy.saved);
              onClose();
              router.refresh();
              return;
            }
            const label = result && !result.ok && "key" in result ? SOCIAL_PLATFORMS.find((platform) => platform.key === result.key)?.label : undefined;
            setError(label ? format(copy.invalid, { label }) : copy.generic);
          });
        }}
      >
        <div className="fieldrow">
          {SOCIAL_PLATFORMS.map((platform) => (
            <div className="field" key={platform.key}>
              <label htmlFor={`social-${platform.key}`}>{platform.label}</label>
              <input
                id={`social-${platform.key}`}
                type="url"
                maxLength={500}
                value={values[platform.key]}
                placeholder={`https://${platform.domains[0]}/yourprofile`}
                onChange={(event) => setValues({ ...values, [platform.key]: event.target.value })}
              />
            </div>
          ))}
        </div>
        <p className="muted small">{copy.note}</p>
        {error ? (
          <p className="rgn-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-footer">
          <button type="submit" className="btn primary" disabled={pending}>
            <Icon name="check" /> {copy.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
