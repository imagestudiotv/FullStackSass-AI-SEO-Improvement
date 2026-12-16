"use client";

import { useCallback, useState, type ReactNode } from "react";

import { isHotLinked } from "@/lib/images/small-copy";

/**
 * Pictures that may be on somebody else's server (a new profile's logo and
 * cover are its website's favicon and og:image, lib/club/funnel.ts; Daniel,
 * 16 Dec 2026): no referrer (many servers refuse a picture asked for from
 * another site) and, when one does not load, what the profile would show
 * without it - its initials, its colour - instead of a broken picture.
 */

/** Whether the picture failed, also when it did before this page's script ran. */
function useBroken() {
  const [broken, setBroken] = useState(false);
  const fail = useCallback(() => setBroken(true), []);
  const watch = useCallback(
    (img: HTMLImageElement | null) => {
      // Finished with no size: failed, or an SVG without one (Firefox) - decode() tells them apart.
      if (img && img.complete && img.naturalWidth === 0) img.decode().catch(fail);
    },
    [fail],
  );
  return { broken, fail, watch };
}

/** A logo on another server (avatar.tsx): the avatar's initials when it does not load. */
export function RemoteAvatar({ src, name, initials, className }: { src: string; name: string; initials: string; className: string }) {
  const { broken, fail, watch } = useBroken();
  return (
    <span className={broken ? className : `${className} has-logo`} title={name}>
      {broken ? (
        initials
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- another site's favicon, fixed-size.
        <img ref={watch} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={fail} />
      )}
    </span>
  );
}

/** A profile's cover, in a box of fixed height; `fallback` when it does not load. `lazy` for one below the first screen. */
export function CoverPicture({ src, alt, className, lazy = false, fallback = null }: { src: string; alt: string; className?: string; lazy?: boolean; fallback?: ReactNode }) {
  const { broken, fail, watch } = useBroken();
  if (broken) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the member's cover in our image bucket, or their website's own picture.
    <img ref={watch} className={className} src={src} alt={alt} loading={lazy ? "lazy" : undefined} decoding="async" referrerPolicy={isHotLinked(src) ? "no-referrer" : undefined} onError={fail} />
  );
}
