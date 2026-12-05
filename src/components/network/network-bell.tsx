"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

import { NotificationBell } from "@/components/notification-bell";
import { Button } from "@/components/ui/button";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import { bellBadge } from "@/lib/club/shell-rules";

/**
 * The dashboard header's bell. On the Network's pages it is the Network's
 * (design dashboardHeader: the bell opens /network/notifications with the
 * Network's unread count, "9+" past nine); everywhere else the app's own
 * notification bell, unchanged.
 */
export function NetworkAwareBell({ networkUnread, networkLabel, ...app }: ComponentProps<typeof NotificationBell> & { networkUnread: number; networkLabel: string }) {
  const pathname = usePathname() ?? "";
  if (!pathname.startsWith("/network")) return <NotificationBell {...app} />;
  const badge = bellBadge(networkUnread);
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href={ENGAGE_PATHS.notifications} aria-label={badge ? `${networkLabel} (${badge})` : networkLabel}>
        <Bell className="size-4" />
        {badge ? (
          <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium tabular-nums text-primary-foreground" aria-hidden="true">
            {badge}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
