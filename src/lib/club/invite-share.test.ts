import { describe, expect, it } from "vitest";

import { inviteAction, inviteShareLinks } from "./invite-share";

/** Explore's "Invite a business" (Daniel's mockup repget-explore-invite-banner.html, 2026-12-08). */

const MESSAGE = "Join me on RepGet Network. Create your free business profile, get discovered and build new connections.";
const LINK = "https://www.repget.com/network/join/image-studio";

describe("the invite dialog's shares", () => {
  it("are the mockup's five links with the member's invitation link and message", () => {
    const links = inviteShareLinks(LINK, MESSAGE, "Join me on RepGet Network");
    const url = encodeURIComponent(LINK);
    const text = encodeURIComponent(`${MESSAGE} ${LINK}`);
    expect(links).toEqual({
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      whatsapp: `https://wa.me/?text=${text}`,
      x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(MESSAGE)}&url=${url}`,
      email: `mailto:?subject=Join%20me%20on%20RepGet%20Network&body=${text}`,
    });
  });
});

describe("what Invite a business does", () => {
  const paths = { origin: "https://www.repget.com", signUp: "/sign-up", createProfile: "/network/profile" };

  it("opens the dialog with /network/join/<handle> for a member with a visible profile (never ?ref=, the partner program)", () => {
    expect(inviteAction({ signedIn: true, inviteHandle: "image-studio" }, paths)).toEqual({ kind: "dialog", link: LINK });
  });

  it("sends a visitor to sign-up and a member without a visible profile to their profile", () => {
    expect(inviteAction({ signedIn: false, inviteHandle: null }, paths)).toEqual({ kind: "link", href: "/sign-up" });
    expect(inviteAction({ signedIn: true, inviteHandle: null }, paths)).toEqual({ kind: "link", href: "/network/profile" });
  });
});
