import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TABS } from "@/components/impact/manage/tabs";
import { ImpactWorkspace } from "@/components/impact/manage/workspace";
import { requireAdmin } from "@/lib/admin/guard";
import { requireSession } from "@/lib/auth-guard";
import { absoluteShareUrl } from "@/lib/club/post-rules";
import { db } from "@/lib/db";
import { organization } from "@/lib/db/schema";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { MANAGE_COPY } from "@/lib/i18n/impact-manage";
import { impactPath } from "@/lib/impact/links";
import { listManageProjects, readManageProject } from "@/lib/impact/manage";
import { instagramConnection } from "@/lib/impact/instagram";
import { youtubeConfigured } from "@/lib/impact/youtube";

import { AdminPage } from "../../_ui/page";

export const metadata: Metadata = { title: "Impact project" };
export const dynamic = "force-dynamic";

/** Any workspace's project, for an administrator: the customer's own dashboard, in English. What is changed here is audited. */
export default async function AdminImpactProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ tab?: string | string[] }> }) {
  const admin = await requireAdmin();
  const session = await requireSession();
  const [{ projectId }, { tab }] = await Promise.all([params, searchParams]);
  const found = await readManageProject({ userId: session.user.id, admin: { email: admin.email } }, projectId);
  if (!found) notFound();
  const [projects, [workspace], instagram] = await Promise.all([
    listManageProjects(found.organizationId),
    db.select({ name: organization.name }).from(organization).where(eq(organization.id, found.organizationId)).limit(1),
    instagramConnection(found.organizationId),
  ]);
  return (
    <AdminPage>
      <ImpactWorkspace
        key={found.project.id}
        project={found.project}
        projects={projects.map(({ id, name }) => ({ id, name }))}
        base="/admin/impact"
        address={absoluteShareUrl(impactPath("en", found.project.slug))}
        youtube={youtubeConfigured()}
        instagram={instagram}
        guest={found.guest ? (workspace?.name ?? "") : null}
        start={TABS.find((key) => key === tab) ?? "overview"}
        copy={IMPACT_COPY.en}
        own={MANAGE_COPY.en}
        locale="en"
      />
    </AdminPage>
  );
}
