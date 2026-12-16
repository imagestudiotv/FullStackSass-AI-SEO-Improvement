import Link from "next/link";
import type { ReactNode } from "react";

import { profilePath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";

import { Avatar } from "./avatar";
import { Icon } from "./icon";

/** A plain list of businesses, each to its profile (Business Rankings, Business Discovery). */
export function BusinessRows({ locale, rows }: { locale: Locale; rows: { id: string; handle: string; businessName: string; logoUrl: string | null; line: string | null; lead?: ReactNode; end?: ReactNode }[] }) {
  return (
    <ol className="panel n17-rows">
      {rows.map((row) => (
        <li key={row.id}>
          {row.lead ?? null}
          <Link href={profilePath(locale, row.handle)}>
            <Avatar name={row.businessName} handle={row.handle} logoUrl={row.logoUrl} />
            <span>
              <strong>{row.businessName}</strong>
              <small>{row.line ?? `@${row.handle}`}</small>
            </span>
          </Link>
          {row.end ?? <Icon name="chevron" className="sm n17-chevron" />}
        </li>
      ))}
    </ol>
  );
}
