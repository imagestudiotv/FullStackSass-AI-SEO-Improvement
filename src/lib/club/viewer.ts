import "server-only";

import { getSession } from "@/lib/auth-guard";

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
};

export const SIGNED_OUT: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };

export async function loadViewer(): Promise<ClubViewer> {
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

/** The viewer's marks on what a page lists: posts upvoted, profiles upvoted and followed, their own profiles. */
export async function viewerMarks(viewer: ClubViewer, input: { postIds?: string[]; profileIds?: string[] }): Promise<{ upvotedPosts: Set<string>; upvotedProfiles: Set<string>; following: Set<string>; own: Set<string> }> {
  const own = new Set(viewer.profiles.map((profile) => profile.id));
  if (!viewer.userId) return { upvotedPosts: new Set(), upvotedProfiles: new Set(), following: new Set(), own };
  const { upvotedPosts } = await import("./feed");
  const { followedProfiles, upvotedProfiles } = await import("./upvotes");
  const [posts, profiles, following] = await Promise.all([
    upvotedPosts(viewer.userId, input.postIds ?? []),
    upvotedProfiles(viewer.userId, input.profileIds ?? []),
    viewer.acting ? followedProfiles(viewer.acting.id, input.profileIds ?? []) : Promise.resolve(new Set<string>()),
  ]);
  return { upvotedPosts: posts, upvotedProfiles: profiles, following, own };
}
