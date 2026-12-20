import type { Metadata } from "next";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getFreeGrowAdmin, type GrantRow } from "@/lib/admin/free-grow";
import { formatDate } from "@/lib/i18n/format";
import { REWARDS } from "@/lib/points/config";

import { AdminPage, AdminPageHeader, AdminSection, AdminStat } from "../_ui/page";
import { GiveForm, LimitForm, PointsSwitch, StopButton } from "./controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Free Grow" };

const day = (value: Date) => formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const weeks = (value: number) => `${value} ${value === 1 ? "week" : "weeks"}`;
const count = (value: number) => new Intl.NumberFormat("en").format(value);

/**
 * Admin -> Free Grow (19 Dec 2026 ticket; docs/points.md): give a business
 * Grow without a card, see what is running and what ended, the month's limit
 * for points, the switch, and the points' totals.
 */
export default async function FreeGrowPage() {
  const data = await getFreeGrowAdmin();
  const { enabled, updatedAt, updatedBy } = data.switch;
  const left = Math.max(0, data.limit - data.used.points);
  return (
    <AdminPage width="default">
      <AdminPageHeader title="Free Grow" description="Give a business the Grow plan for a number of days, without a card. Members of the Network can also use their points for it. A free period never counts as a paid plan." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStat label="Running now" value={data.running.length} hint={`${data.running.filter((row) => row.source === "admin").length} given by you, ${data.running.filter((row) => row.source === "points").length} with points`} />
        <AdminStat label="Weeks from points this month" value={`${data.used.points} / ${data.limit}`} hint={left ? `${left} still free. A month counts as 4.` : "Used up: members are told to come back next month."} />
        <AdminStat label="Members with points" value={count(data.points.members)} hint={`With ${REWARDS[0].points} or more, enough for a week: ${count(data.points.ready)}`} />
        <AdminStat label="Points earned" value={count(data.points.earned)} hint={`${count(data.points.today)} today · ${count(data.points.spent)} spent · ${count(data.points.invites)} paid for invitations`} />
      </div>

      <AdminSection id="give" title="Give Grow to a business" description="It starts now and stops by itself. Nothing the website made is deleted at the end." bodyClassName="p-0">
        <GiveForm />
      </AdminSection>

      <AdminSection id="running" title="Running" description="Soonest to end first. Dates are UTC." bodyClassName="p-0">
        <Grants rows={data.running} empty="No free period is running." running />
      </AdminSection>

      <PointsSwitch enabled={enabled} changed={updatedAt ? `Last changed by ${updatedBy ?? "an administrator"} on ${day(updatedAt)}.` : "Never switched on."} />

      <AdminSection id="limit" title="Limit for points" description={`This month: ${weeks(data.used.points)} started with points${data.used.admin ? `, and ${data.used.admin} given by you, which are not counted` : ""}.`} bodyClassName="p-0">
        <LimitForm limit={data.limit} used={data.used.points} />
      </AdminSection>

      <AdminSection id="ended" title="Ended" description="The 50 newest." bodyClassName="p-0">
        <Grants rows={data.ended} empty="None yet." />
      </AdminSection>
    </AdminPage>
  );
}

function Grants({ rows, empty, running = false }: { rows: GrantRow[]; empty: string; running?: boolean }) {
  if (!rows.length) return <p className="p-5 text-sm text-muted-foreground">{empty}</p>;
  return (
    <Table className="[&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5">
      <TableHeader>
        <TableRow>
          <TableHead>Website</TableHead>
          <TableHead>From</TableHead>
          <TableHead>Days</TableHead>
          <TableHead>{running ? "Ends" : "Ended"}</TableHead>
          <TableHead>Note</TableHead>
          {running ? (
            <TableHead>
              <span className="sr-only">Stop</span>
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">
              {row.domain}
              {row.websiteId ? null : <span className="block text-xs font-normal text-muted-foreground">website deleted</span>}
            </TableCell>
            <TableCell>
              {row.source === "admin" ? "Given" : `${count(row.pointsSpent)} points`}
              {row.givenBy ? <span className="block text-xs text-muted-foreground">{row.givenBy}</span> : null}
            </TableCell>
            <TableCell className="tabular-nums">{row.days}</TableCell>
            <TableCell>
              {day(row.stoppedAt ?? row.endsAt)}
              <span className="block text-xs text-muted-foreground">
                {running ? `${row.daysLeft} ${row.daysLeft === 1 ? "day" : "days"} left` : row.stoppedAt ? `stopped by ${row.stoppedBy ?? "an administrator"}` : `started ${day(row.startsAt)}`}
              </span>
            </TableCell>
            <TableCell className="max-w-56 text-sm whitespace-normal text-muted-foreground">{row.note}</TableCell>
            {running ? (
              <TableCell className="text-right">
                <StopButton id={row.id} domain={row.domain} points={row.source === "points"} />
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
