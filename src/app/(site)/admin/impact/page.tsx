import type { Metadata } from "next";
import Link from "next/link";

import { formatDate } from "@/lib/i18n/format";
import { getImpactAdmin } from "@/lib/impact/admin";
import { impactListPath, impactPath } from "@/lib/impact/links";

import { AdminPage, AdminPageHeader, AdminSection } from "../_ui/page";
import { ImpactSwitch } from "./controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Impact" };

const when = (value: Date) => formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Admin -> Impact (docs/impact.md): the switch of the public reports, and the newest projects. Not in the menu yet. */
export default async function ImpactAdminPage() {
  const data = await getImpactAdmin();
  const { enabled, updatedAt, updatedBy } = data.switch;
  return (
    <AdminPage width="default">
      <AdminPageHeader title="RepGet Impact" description="Campaign reports at /impact/<project>, and their list at /network/impact." />
      <ImpactSwitch enabled={enabled} changed={updatedAt ? `Last changed by ${updatedBy ?? "an administrator"} on ${when(updatedAt)} UTC.` : "Never switched on."} />
      <AdminSection title="Projects" description={data.ready ? "The 50 newest." : "The database does not have the Impact tables yet (migration 0130)."}>
        {data.projects.length ? (
          <ul className="divide-y text-sm">
            {data.projects.map((project) => (
              <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 break-words">
                  {project.name}
                  <span className="text-muted-foreground">
                    {" "}
                    · {project.visibility}
                    {project.isSample ? " · sample data" : ""} · {when(project.createdAt)}
                  </span>
                </span>
                {project.visibility === "public" ? (
                  <Link className="text-primary underline underline-offset-2" href={impactPath("en", project.slug)}>
                    Open report
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No projects yet.</p>
        )}
        <p className="mt-3 text-sm">
          <Link className="text-primary underline underline-offset-2" href={impactListPath("en")}>
            Open the list of public reports
          </Link>
        </p>
      </AdminSection>
    </AdminPage>
  );
}
