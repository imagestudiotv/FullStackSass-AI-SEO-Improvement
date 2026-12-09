import { requireAdmin } from "@/lib/admin/guard";
import { getAdminProject, listInbox, markRead } from "@/lib/website-projects/service";

import { ProjectsApp, type AppView } from "./projects-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "Website projects" };

/**
 * Admin -> Website projects (Dec 8 ticket): the project inbox and chat for
 * website creation, redesign and improvement requests (projects-app.tsx).
 * ?project= opens one, ?kind=improvements shows the improvement requests only.
 * Opening a project marks what the client wrote as read for the team, which
 * clears it from the inbox's and the sidebar's counts.
 */
export default async function AdminWebsiteProjectsPage({ searchParams }: PageProps<"/admin/website-projects">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const view: AppView = params.kind === "improvements" ? "improvements" : "all";
  const kind = view === "improvements" ? "improvements" : null;
  const requested = typeof params.project === "string" ? params.project : null;

  let inbox = await listInbox({ kind });
  const selectedId = requested && /^[0-9a-f-]{36}$/i.test(requested) ? requested : (inbox.projects[0]?.id ?? null);
  let project = selectedId ? await getAdminProject(selectedId) : null;
  if (project && project.unread > 0) {
    await markRead({ side: "team", userId: admin.userId, email: admin.email, name: null }, project.id);
    // Read again, so the inbox and the counts no longer show it as new.
    [inbox, project] = await Promise.all([listInbox({ kind }), getAdminProject(project.id)]);
  }

  return <ProjectsApp view={view} inbox={inbox.projects} newCount={inbox.newCount} unreadCount={inbox.unreadCount} project={project} />;
}
