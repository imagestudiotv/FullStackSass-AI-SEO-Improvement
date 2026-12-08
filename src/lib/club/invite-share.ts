import { invitePath } from "./engage-config";

/**
 * The Explore invite dialog's share links (Daniel's mockup
 * repget-explore-invite-banner.html, its `shares` object): the member's own
 * invitation link (/network/join/<handle>, lib/club/engage-config.ts
 * invitePath - never ?ref=, which is the partner program) with the
 * mockup's message. Pure.
 */
export type InviteShareKey = "linkedin" | "facebook" | "whatsapp" | "x" | "email";

export const INVITE_SHARE_KEYS: readonly InviteShareKey[] = ["linkedin", "facebook", "whatsapp", "x", "email"];

export function inviteShareLinks(link: string, message: string, subject: string): Record<InviteShareKey, string> {
  const url = encodeURIComponent(link);
  const text = encodeURIComponent(`${message} ${link}`);
  return {
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    whatsapp: `https://wa.me/?text=${text}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${url}`,
    email: `mailto:?subject=${encodeURIComponent(subject)}&body=${text}`,
  };
}

/**
 * What "Invite a business" does for this viewer (Daniel's brief): a member
 * with a visible profile opens the dialog with their invitation link; a
 * visitor goes to sign-up; a member without a visible profile goes to
 * create (or show) their profile.
 */
export type InviteAction = { kind: "dialog"; link: string } | { kind: "link"; href: string };

export function inviteAction(viewer: { signedIn: boolean; inviteHandle: string | null }, paths: { origin: string; signUp: string; createProfile: string }): InviteAction {
  if (!viewer.signedIn) return { kind: "link", href: paths.signUp };
  if (!viewer.inviteHandle) return { kind: "link", href: paths.createProfile };
  return { kind: "dialog", link: `${paths.origin}${invitePath(viewer.inviteHandle)}` };
}
