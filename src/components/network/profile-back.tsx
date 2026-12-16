"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Icon } from "./icon";
import { takeSearchReturn } from "./search-return";

/** The way back above a profile (16 Dec 2026 design .profile-return): to the directory, or to the search the reader opened it from. */
export function ProfileBack({ href, label, searchLabel }: { href: string; label: string; searchLabel: string }) {
  const path = usePathname();
  const [search, setSearch] = useState<string | null>(null);
  useEffect(() => {
    const from = takeSearchReturn(window.location.pathname);
    // Only the browser knows it, so the server's line is the directory's.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (from) setSearch(from);
  }, [path]);
  return (
    <Link className="n17-profile-back" href={search ?? href}>
      <Icon name="arrowleft" className="sm" /> {search ? searchLabel : label}
    </Link>
  );
}
