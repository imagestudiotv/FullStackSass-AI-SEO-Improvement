import type { Metadata } from "next";

import { getBlogProfilesAdmin } from "@/lib/admin/blog-profiles";
import { formatDate } from "@/lib/i18n/format";

import { AdminPage, AdminPageHeader } from "../../_ui/page";
import { EngagementSwitch, ProfilesManager } from "./profiles-manager";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Blog profiles" };

/**
 * Admin -> Blog -> Blog profiles (Daniel, 2026-12-02): RepGet's own profiles
 * on the blog, all run from one owner account, and the switch for their
 * automatic upvotes and comments on new posts (lib/admin/blog-profiles.ts).
 */
export default async function BlogProfilesPage() {
  const data = await getBlogProfilesAdmin();
  const changed = data.updatedAt
    ? `Last changed by ${data.updatedBy ?? "an administrator"} on ${formatDate(data.updatedAt, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC.`
    : "Never switched on.";
  return (
    <AdminPage width="default">
      <AdminPageHeader
        back={{ href: "/admin/blog", label: "Blog" }}
        title="Blog profiles"
        description="RepGet's own profiles on the blog, all run from one account (like LinkedIn pages). Each comment shows the profile's name, round picture and label; the name links to its link."
      />
      <EngagementSwitch enabled={data.enabled} activeProfiles={data.profiles.filter((profile) => profile.active).length} changed={changed} />
      <ProfilesManager profiles={data.profiles} adminEmail={data.adminEmail} />
    </AdminPage>
  );
}
