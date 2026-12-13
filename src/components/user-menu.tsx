"use client";

import { Award, Handshake, LogOut, Moon, Pencil, ShieldCheck, Sun, User, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { setTheme, useDarkTheme } from "@/components/theme-toggle";
import { authClient } from "@/lib/auth-client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type UserMenuProps = {
  name: string;
  email: string;
  image?: string | null;
  /**
   * Whether to offer the admin area.
   *
   * Resolved on the SERVER by the layout that renders this menu, because
   * isAdmin() reads ADMIN_EMAILS - a server-only value that must never reach
   * the browser. False by default so a caller that forgets to pass it hides
   * the link rather than showing one that 404s.
   *
   * This is a convenience, not a boundary: /admin re-checks on every request
   * and returns 404 to everyone else. Passing true here gets a non-admin
   * nothing but a broken link.
   */
  isAdmin?: boolean;
  /**
   * The word for the admin entry, already in the reader's language.
   *
   * Passed in rather than hardcoded: every other string in this header comes
   * from the dictionary, and "Admin" was the one English word left on a
   * German or Spanish screen. Defaulted so the prop stays optional for
   * callers that never show the entry.
   */
  adminLabel?: string;
  /**
   * The cash partner portal, for a user who owns a partner profile - decided
   * on the server. Absent for everyone else.
   */
  partnerPortalLabel?: string;
  /**
   * The Network's account items (design account-menu: My profile, Edit my
   * profile, Credits & referrals, My reputation, Light/Dark mode), shown at
   * the top while a Network page is open. Absent for a member with no
   * Network profile.
   */
  network?: NetworkAccount;
  /** "funnel": the onboarding header's account mark from the funnel design (name shown on phones too). */
  variant?: "default" | "funnel";
  /**
   * The dashboard's phone header (Daniel's design, 13 Dec 2026, .avatar at
   * 720px and narrower): the 27px avatar alone, the name only above 720px.
   */
  phoneCompact?: boolean;
};

export type NetworkAccount = {
  name: string;
  handle: string;
  profileHref: string;
  editHref: string;
  creditsHref: string;
  reputationHref: string;
  labels: { myProfile: string; editProfile: string; credits: string; myReputation: string; lightMode: string; darkMode: string };
};

/**
 * The account menu, in every authenticated header.
 *
 * WHY THE ADMIN LINK LIVES HERE: it used to sit in the (app) layout's header
 * only, so it vanished the moment an administrator was anywhere else - and
 * signing in with a fresh admin account goes straight to /onboarding, which
 * is a different route group with a deliberately stripped header. The effect
 * was that an admin could not reach /admin at all until they had finished
 * the setup wizard, which is the one thing an administrator has no reason to
 * do.
 *
 * This menu is rendered by BOTH layouts, so putting it here fixes every
 * authenticated screen at once and keeps working for any route group added
 * later.
 */
export function UserMenu({
  name,
  email,
  image,
  isAdmin = false,
  adminLabel = "Admin",
  partnerPortalLabel,
  network,
  variant = "default",
  phoneCompact = false,
}: UserMenuProps) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const dark = useDarkTheme();
  const funnel = variant === "funnel";
  const onNetwork = Boolean(network) && pathname.startsWith("/network");
  const [pending, setPending] = useState(false);

  const initials =
    name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || email[0]?.toUpperCase();

  async function handleSignOut() {
    setPending(true);
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      toast.error(error.message ?? "Could not sign out");
      return;
    }
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={phoneCompact ? "h-auto gap-2 px-2 py-1.5 max-[720px]:p-0 max-[720px]:hover:bg-transparent" : "h-auto gap-2 px-2 py-1.5"}>
          {funnel ? (
            /* The onboarding funnel's account mark (repget-funnel-business-pro-preview.html .account): name at every width. */
            <>
              <Avatar className="size-[31px] border min-[761px]:size-[34px]">
                {image ? <AvatarImage src={image} alt={name} /> : null}
                <AvatarFallback className="bg-background text-[11px] font-bold text-[#c44b00] dark:text-[#ff934d]">{initials}</AvatarFallback>
              </Avatar>
              <span className="max-w-[40vw] truncate text-xs font-semibold min-[761px]:text-[13px]">{name}</span>
            </>
          ) : (
            <>
              <Avatar className={phoneCompact ? "size-7 max-[720px]:size-[27px]" : "size-7"}>
                {image ? <AvatarImage src={image} alt={name} /> : null}
                <AvatarFallback className={phoneCompact ? "text-xs max-[720px]:text-[10px] max-[720px]:font-semibold" : "text-xs"}>{initials}</AvatarFallback>
              </Avatar>
              <span className={phoneCompact ? "hidden text-sm min-[721px]:inline" : "hidden text-sm sm:inline"}>{name}</span>
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col">
            <span className="text-sm font-medium">{name}</span>
            <span className="text-xs text-muted-foreground">{email}</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {onNetwork && network ? (
          <>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col">
                <span className="text-sm font-medium">{network.name}</span>
                <span className="text-xs text-muted-foreground">@{network.handle}</span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href={network.profileHref}>
                <User className="size-4" />
                {network.labels.myProfile}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={network.editHref}>
                <Pencil className="size-4" />
                {network.labels.editProfile}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={network.creditsHref}>
                <Wallet className="size-4" />
                {network.labels.credits}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={network.reputationHref}>
                <Award className="size-4" />
                {network.labels.myReputation}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme(dark ? "light" : "dark")}>
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {dark ? network.labels.lightMode : network.labels.darkMode}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        {/*
          Above Sign out, and separated from it. The two are the only items
          here, and putting a navigation directly beside the control that ends
          the session invites the wrong click.
        */}
        {partnerPortalLabel ? (
          <>
            <DropdownMenuItem asChild>
              <Link href="/partner">
                <Handshake className="size-4" />
                {partnerPortalLabel}
              </Link>
            </DropdownMenuItem>
            {isAdmin ? null : <DropdownMenuSeparator />}
          </>
        ) : null}
        {isAdmin ? (
          <>
            <DropdownMenuItem asChild>
              <Link href="/admin">
                <ShieldCheck className="size-4" />
                {adminLabel}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={handleSignOut} disabled={pending}>
          <LogOut className="size-4" />
          {pending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
