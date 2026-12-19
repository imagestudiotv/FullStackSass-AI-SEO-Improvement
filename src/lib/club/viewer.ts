import "server-only";

import { getSession } from "@/lib/auth-guard";
import { impactInMenus } from "@/lib/impact/menu";

import { defaultActing } from "./acting";
import { unreadCount } from "./messages";
import { ownedProfiles, type OwnedProfile } from "./ownership";

/**
 * Who is looking at a Network page (docs/network.md): signed out, or
 * signed in with the profiles they may act as. The pages are rendered per
 * request (their counts change with every upvote), so this is read on the
 * server. The acting profile follows the website selected in the dashboard
 * or the Network menu's switcher (lib/club/acting-choice.ts).
 */
export type ClubViewer = {
  signedIn: boolean;
  userId: string | null;
  profiles: OwnedProfile[];
  acting: OwnedProfile | null;
  unread: number;
  /** RepGet Impact is open, so the menu lists its reports (lib/impact/menu.ts). */
  impact?: boolean;
};

export const SIGNED_OUT: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };

export async function loadViewer(): Promise<ClubViewer> {
  const [viewer, impact] = await Promise.all([readViewer(), impactInMenus()]);
  return impact ? { ...viewer, impact } : viewer;
}

async function readViewer(): Promise<ClubViewer> {
  let session: Awaited<ReturnType<typeof getSession>> = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }
  const userId = session?.user?.id ?? null;
  if (!userId) return SIGNED_OUT;
  try {
    const profiles = await ownedProfiles(userId);
    const acting = await defaultActing(profiles);
    const unread = await unreadCount(profiles.map((profile) => profile.id));
    return { signedIn: true, userId, profiles, acting, unread };
  } catch (error) {
    // Before migration 0110, or a database hiccup: the page still renders, as for a member with no profile.
    console.error("[club] the viewer's profiles could not be read", error);
    return { signedIn: true, userId, profiles: [], acting: null, unread: 0 };
  }
}

export type ViewerMarks = {
  upvotedPosts: Set<string>;
  upvotedProfiles: Set<string>;
  following: Set<string>;
  /** The profile the viewer acts as ("You"): no upvote, follow or message. The account's other profiles are other businesses (18 Dec 2026). */
  own: Set<string>;
  /** Every profile of the account: what it may edit and delete. */
  manage: Set<string>;
};

/** The viewer's marks on what a page lists, as the profile they act as: posts upvoted, profiles upvoted and followed, themselves. */
export async function viewerMarks(viewer: ClubViewer, input: { postIds?: string[]; profileIds?: string[] }): Promise<ViewerMarks> {
  const own = new Set(viewer.acting ? [viewer.acting.id] : []);
  const manage = new Set(viewer.profiles.map((profile) => profile.id));
  if (!viewer.userId) return { upvotedPosts: new Set(), upvotedProfiles: new Set(), following: new Set(), own, manage };
  const { upvotedPosts } = await import("./feed");
  const { followedProfiles, upvotedProfiles } = await import("./upvotes");
  const [posts, profiles, following] = await Promise.all([
    upvotedPosts(viewer.userId, input.postIds ?? [], undefined, viewer.acting?.id),
    upvotedProfiles(viewer.userId, input.profileIds ?? [], undefined, viewer.acting?.id),
    viewer.acting ? followedProfiles(viewer.acting.id, input.profileIds ?? []) : Promise.resolve(new Set<string>()),
  ]);
  return { upvotedPosts: posts, upvotedProfiles: profiles, following, own, manage };
}
