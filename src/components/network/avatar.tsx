import { avatarTone, initialsOf } from "@/lib/club/handles";
import { isHotLinked, smallCopy } from "@/lib/images/small-copy";

import { RemoteAvatar } from "./remote-picture";

/** How wide each size is drawn (network.css .avatar). */
const DRAWN = { "": 44, small: 33, large: 82, xlarge: 96 } as const;

/**
 * A profile's picture as the design draws it (.rgn .avatar): its logo, or
 * its initials on one of eight colours chosen by its handle. An uploaded
 * logo offers its 160 px copy beside the 512 px one (16 Dec 2026); one on
 * another server falls back to the initials (remote-picture.tsx).
 */
export function Avatar({
  name,
  handle,
  logoUrl,
  size = "",
  round = false,
}: {
  name: string;
  handle: string;
  logoUrl: string | null;
  size?: "" | "small" | "large" | "xlarge";
  round?: boolean;
}) {
  const classes = ["avatar", `a${avatarTone(handle)}`, size, round ? "round" : ""].filter(Boolean).join(" ");
  if (logoUrl && isHotLinked(logoUrl)) return <RemoteAvatar key={logoUrl} src={logoUrl} name={name} initials={initialsOf(name)} className={classes} />;
  const small = smallCopy(logoUrl);
  return (
    <span className={logoUrl ? `${classes} has-logo` : classes} title={name}>
      {logoUrl ? (
        // The owner's uploaded logo or one of ours (/images); small and fixed-size.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={small?.url ?? logoUrl} srcSet={small ? `${small.url} ${small.edge}w, ${logoUrl} 512w` : undefined} sizes={small ? `${DRAWN[size]}px` : undefined} alt="" loading="lazy" decoding="async" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
