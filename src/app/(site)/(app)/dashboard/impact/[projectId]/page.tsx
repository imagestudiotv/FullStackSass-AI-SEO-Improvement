import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TABS } from "@/components/impact/manage/tabs";
import { ImpactWorkspace } from "@/components/impact/manage/workspace";
import { absoluteShareUrl } from "@/lib/club/post-rules";
import { requireSession } from "@/lib/auth-guard";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { MANAGE_COPY } from "@/lib/i18n/impact-manage";
import { impactPath } from "@/lib/impact/links";
import { listManageProjects, readManageProject } from "@/lib/impact/manage";
import { requireImpact } from "@/lib/impact/switch";
import { instagramConnection } from "@/lib/impact/instagram";
import { youtubeConfigured } from "@/lib/impact/youtube";

export const metadata: Metadata = { title: "RepGet Impact" };
export const dynamic = "force-dynamic";

/** One project for the people of its workspace. Somebody else's is the same 404 as an unknown one. */
export default async function ImpactProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ tab?: string | string[] }> }) {
  await requireImpact();
  const session = await requireSession();
  const [{ projectId }, { tab }] = await Promise.all([params, searchParams]);
  // Administrators work on other people's projects under /admin/impact, where it is logged and said on the page.
  const found = await readManageProject({ userId: session.user.id, admin: null }, projectId);
  if (!found) notFound();
  const [locale, projects, instagram] = await Promise.all([resolveAppLocale(session.user.id), listManageProjects(found.organizationId), instagramConnection(found.organizationId)]);
  return (
    <ImpactWorkspace
      key={found.project.id}
      project={found.project}
      projects={projects.map(({ id, name }) => ({ id, name }))}
      base="/dashboard/impact"
      address={absoluteShareUrl(impactPath("en", found.project.slug))}
      youtube={youtubeConfigured()}
      instagram={instagram}
      guest={null}
      start={TABS.find((key) => key === tab) ?? "overview"}
      copy={IMPACT_COPY[locale]}
      own={MANAGE_COPY[locale]}
      locale={locale}
    />
  );
}
