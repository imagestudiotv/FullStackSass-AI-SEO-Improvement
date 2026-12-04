import { avatarTone, initialsOf } from "@/lib/club/handles";

/**
 * A profile's picture as the design draws it (.rgn .avatar): its logo, or
 * its initials on one of eight colours chosen by its handle.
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
  const classes = ["avatar", `a${avatarTone(handle)}`, size, round ? "round" : "", logoUrl ? "has-logo" : ""].filter(Boolean).join(" ");
  return (
    <span className={classes} title={name}>
      {logoUrl ? (
        // A logo from the profile's owner or the site (https or /images); small and fixed-size.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
