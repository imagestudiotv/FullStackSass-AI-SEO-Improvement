"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { markImpactProject, setImpactPublic, type ProjectMark } from "@/lib/impact/admin";

/** RepGet Impact's public pages (Daniel, 19 Dec 2026): off by default, administrators only. */
export function ImpactSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setImpactPublic(on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "Public Impact reports are open to everybody" : "Impact reports are only for administrators again");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Public Impact reports
          </h2>
          <p className="text-sm text-muted-foreground">
            Off: /impact/... and /network/impact do not exist for visitors and members (404); administrators can open them. On: everybody can open the projects whose owner made them public. Private projects stay a 404 in both cases.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}

type MarksProps = { id: string; name: string; /** The public report's address while readers can open it. */ report: string | null; removed: boolean; featured: boolean; sample: boolean };

/** What an administrator does with one project: open it, feature it, mark it as a sample, take it down. */
export function ProjectMarks({ id, name, report, removed, featured, sample }: MarksProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const mark = (what: ProjectMark, on: boolean, done: string) =>
    start(async () => {
      const result = await markImpactProject(id, what, on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(`${name}: ${done}`);
      router.refresh();
    });
  const takeDown = () => {
    if (window.confirm(`Take "${name}" down? Its public report answers 404 until you put it back. The owner keeps the project and sees that RepGet took it down.`)) mark("removed", true, "taken down");
  };
  return (
    <div className="flex items-center justify-end gap-1">
      <Button asChild size="sm" variant="outline">
        <Link href={`/admin/impact/${id}`}>Open</Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="size-8" disabled={pending} aria-label={`More for ${name}`}>
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {report ? (
            <DropdownMenuItem asChild>
              <Link href={report} target="_blank">
                Open public report
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => mark("featured", !featured, featured ? "no longer featured" : "featured")}>{featured ? "Stop featuring" : "Feature"}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => mark("sample", !sample, sample ? "no longer a sample" : "marked as a sample")}>{sample ? "Remove sample mark" : "Mark as sample"}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {removed ? <DropdownMenuItem onSelect={() => mark("removed", false, "put back")}>Put back</DropdownMenuItem> : <DropdownMenuItem onSelect={takeDown}>Take down</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
