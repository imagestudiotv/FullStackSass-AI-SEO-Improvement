import type { Spotlight } from "@/lib/club/profile-look";

import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";

/**
 * A profile's website link (the design's websiteLink): its rel from the
 * dofollow state (lib/club/links.ts profileLinkRel), the click beacon
 * (data-club-click, pay/click-beacon.tsx), and the link spotlight when the
 * dofollow comes from the badge (a sparkle) or a purchase ("Sponsored").
 * Server-safe (no state).
 */
export function WebsiteLink({
  href,
  label,
  className,
  rel,
  profileId,
  spotlight,
  copy,
}: {
  href: string;
  label: string;
  className: string;
  rel: string | undefined;
  profileId: string;
  spotlight: Spotlight;
  copy: { paidTitle: string; badgeTitle: string; sponsored: string };
}) {
  return (
    <a className={`${className}${spotlight ? " link-spotlight" : ""}`} href={href} target="_blank" rel={rel} data-club-click={profileId}>
      {label}
      {spotlight ? (
        <>
          {" "}
          <span className="spotlight-mini" title={spotlight === "paid" ? copy.paidTitle : copy.badgeTitle}>
            {spotlight === "paid" ? copy.sponsored : <EngageIcon name="sparkle" className="sm" />}
          </span>
        </>
      ) : null}{" "}
      <Icon name="external" className="sm" />
    </a>
  );
}
