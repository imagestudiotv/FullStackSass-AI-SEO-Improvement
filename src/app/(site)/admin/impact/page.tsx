import { ChartNoAxesCombined } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageFrom } from "@/lib/admin/shared";
import { formatDate } from "@/lib/i18n/format";
import { getImpactAdmin } from "@/lib/impact/admin";
import { impactListPath, impactPath } from "@/lib/impact/links";

import { AdminPage, AdminPageHeader } from "../_ui/page";
import { AdminEmpty } from "../_ui/states";
import { AdminTableCard } from "../_ui/table";
import { AdminToolbar } from "../_ui/toolbar";
import { plural } from "../organizations/list-parts";
import { Pagination } from "../pagination";
import { ImpactSwitch, ProjectMarks } from "./controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Impact" };

const BASE = "/admin/impact";
const when = (value: Date) => formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Admin -> Impact (docs/impact.md): the switch, and every project of every workspace. */
export default async function ImpactAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const data = await getImpactAdmin({ query: search, page: pageFrom(params.page) });
  const { enabled, updatedAt, updatedBy } = data.switch;
  return (
    <AdminPage>
      <AdminPageHeader
        title="RepGet Impact"
        description="Campaign reports at /impact/<project>, and their list at /network/impact."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={impactListPath("en")}>List of public reports</Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/impact">My own projects</Link>
            </Button>
          </>
        }
      />
      <ImpactSwitch enabled={enabled} changed={updatedAt ? `Last changed by ${updatedBy ?? "an administrator"} on ${when(updatedAt)} UTC.` : "Never switched on."} />
      <AdminToolbar searchPlaceholder="Search project, owner or workspace" resultLabel={plural(data.total, "project")} />
      <AdminTableCard footer={data.projects.length ? <Pagination page={data.page} pageSize={data.pageSize} total={data.total} params={{ q: search || undefined }} basePath={BASE} /> : null}>
        {data.projects.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead className="hidden md:table-cell">Owner</TableHead>
                <TableHead className="hidden sm:table-cell">Rows</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.projects.map((project) => (
                <TableRow key={project.id}>
                  <TableCell>
                    <Link className="font-medium underline-offset-2 hover:underline" href={`${BASE}/${project.id}`}>
                      {project.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {project.preparedBy}
                      <span className="md:hidden"> · {project.owner ?? project.workspace}</span>
                    </p>
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      <Badge variant={project.visibility === "public" ? "default" : "outline"}>{project.visibility === "public" ? "Public" : "Private"}</Badge>
                      {project.removedAt ? <Badge variant="destructive">Taken down</Badge> : null}
                      {project.featured ? <Badge variant="secondary">Featured</Badge> : null}
                      {project.isSample ? <Badge variant="secondary">Sample</Badge> : null}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <p>{project.workspace}</p>
                    <p className="text-xs text-muted-foreground">{project.owner ?? "No member"}</p>
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{project.entered}</TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{when(project.createdAt)}</TableCell>
                  <TableCell>
                    <ProjectMarks
                      id={project.id}
                      name={project.name}
                      report={project.visibility === "public" && !project.removedAt ? impactPath("en", project.slug) : null}
                      removed={project.removedAt !== null}
                      featured={project.featured}
                      sample={project.isSample}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : data.ready ? (
          <AdminEmpty filtering={Boolean(search)} icon={ChartNoAxesCombined} noun="projects" title="No projects yet" description="Every project of every workspace appears here." clearHref={BASE} />
        ) : (
          <p className="p-5 text-sm text-muted-foreground">The database does not have the Impact tables yet (migrations 0130 and 0133).</p>
        )}
      </AdminTableCard>
    </AdminPage>
  );
}
