import type { Metadata } from "next";
import Link from "next/link";

import { formatDate, formatNumber } from "@/lib/i18n/format";
import { getMonthlyBannersAdmin } from "@/lib/monthly-banner/admin";

import { AdminPage, AdminPageHeader, AdminSection, AdminStat } from "../_ui/page";
import { MonthlyBannerSwitch, MonthlyBannerTools } from "./monthly-banner-controls";

export const metadata: Metadata = { title: "Monthly banners" };

const FROM: Record<string, string> = {
  settings: "Customer's banner words",
  homepage: "Homepage",
  analysis: "Website analysis",
};

/**
 * Admin -> Monthly banners (client, 22 Dec 2026; docs/monthly-banner.md): the switch, this month in figures, the
 * latest banners with their email's outcome, a preview of any website's banner and a test email to oneself.
 */
export default async function AdminMonthlyBannersPage() {
  const data = await getMonthlyBannersAdmin();
  const emails = (status: string) => data.emails.find((row) => row.status === status)?.count ?? 0;

  return (
    <AdminPage width="default">
      <AdminPageHeader
        title="Monthly banners"
        description="Once a month, on the 1st at 09:00 UTC, each active website (paid, trial, and Free with a confirmed account) gets a banner made from its own name, colours, logo and words, and an email with it. No AI and no paid picture: it costs nothing. Off until switched on here."
        meta={
          data.updatedAt ? (
            <span>
              Last changed {formatDate(data.updatedAt, "en", { day: "numeric", month: "short", year: "numeric" })}
              {data.updatedBy ? ` by ${data.updatedBy}` : ""}
            </span>
          ) : (
            <span>Never switched on.</span>
          )
        }
      />

      <AdminSection title="Switch" bodyClassName="p-0">
        <MonthlyBannerSwitch enabled={data.enabled} />
        {!data.emailsOn ? (
          <p className="border-t px-4 py-3 text-sm text-amber-700 sm:px-5 dark:text-amber-400">
            Lifecycle emails are off (<Link href="/admin/emails" className="underline underline-offset-2">Admin -&gt; Emails</Link>): banners are made, but no email goes until they are on.
            Then &quot;Make this month&apos;s banners now&quot; sends the emails still owed.
          </p>
        ) : null}
      </AdminSection>

      <div className="grid gap-3 sm:grid-cols-4">
        <AdminStat label={`Made for ${data.month}`} value={formatNumber(data.made, "en")} />
        <AdminStat label="Still to make" value={formatNumber(data.waiting, "en")} hint="Eligible websites without this month's banner" />
        <AdminStat label="Emails sent" value={formatNumber(emails("sent"), "en")} />
        <AdminStat label="Emails not sent" value={formatNumber(data.made - emails("sent"), "en")} hint="Skipped (unsubscribed, emails off), failed or not yet" />
      </div>

      <AdminSection
        title="Preview and test"
        description="What a website's banner would look like if it were made now, read from its website at this moment. Nothing is saved. The test email goes only to you."
      >
        <MonthlyBannerTools websites={data.websites} enabled={data.enabled} />
      </AdminSection>

      <AdminSection title="Latest banners" description="The 40 most recent, with where the words came from and what happened to the email. Cost is always $0.00." bodyClassName="p-0">
        {data.recent.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">No banner yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-5 py-2 text-left font-medium">Website</th>
                  <th scope="col" className="px-5 py-2 text-left font-medium">Month</th>
                  <th scope="col" className="px-5 py-2 text-left font-medium">Headline</th>
                  <th scope="col" className="px-5 py-2 text-left font-medium">Words from</th>
                  <th scope="col" className="px-5 py-2 text-left font-medium">Email</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((row) => (
                  <tr key={row.id} className="border-b last:border-b-0 align-top">
                    <td className="px-5 py-2.5 [overflow-wrap:anywhere]">
                      <a href={`/api/monthly-banners/${row.id}?size=wide`} target="_blank" rel="noreferrer" className="font-medium underline-offset-2 hover:underline">
                        {row.domain}
                      </a>
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap">{row.month}</td>
                    <td className="px-5 py-2.5">{row.headline}</td>
                    <td className="px-5 py-2.5 text-muted-foreground">{FROM[row.wordsFrom] ?? row.wordsFrom}</td>
                    <td className="px-5 py-2.5">
                      {row.emailStatus ?? "not sent yet"}
                      {row.emailReason ? <span className="text-muted-foreground"> ({row.emailReason})</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </AdminPage>
  );
}
