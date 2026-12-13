import { Globe } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader, PageShell } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { requireSession } from "@/lib/auth-guard";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { improvementsHref } from "@/lib/opportunities/shared";
import { listAccessibleWebsites } from "@/lib/websites/accessible";
import { readSelectedWebsite, resolveWebsiteId } from "@/lib/websites/selected";

export const dynamic = "force-dynamic";

/**
 * The sidebar's "Website improvements" (Add-ons): the selected website's
 * improvements page, in the app. It used to open the public
 * /website-improvements page, which took a signed-in customer out of the
 * dashboard (Daniel, 12 Dec: "Registered people must absolutely NOT leave the
 * dashboard"). With no website of their own yet, a short page here says how
 * to start, still inside the app.
 */
export default async function ImprovementsEntryPage() {
  const session = await requireSession();
  const [{ locale }, websites, remembered] = await Promise.all([getAppMessages(session.user.id), listAccessibleWebsites(), readSelectedWebsite()]);
  const owned = websites.filter((site) => site.access === "owner");
  const target = resolveWebsiteId(null, remembered, owned.map((site) => site.id)) ?? owned[0]?.id ?? null;
  if (target) redirect(improvementsHref(target));

  const p = improvementsCopy(locale).page;
  return (
    <PageShell>
      <PageHeader title={p.title} />
      <EmptyState
        icon={Globe}
        title={p.noWebsiteTitle}
        description={p.noWebsiteBody}
        className="bg-card"
        action={
          <Button asChild>
            <Link href="/websites/new">{p.addWebsite}</Link>
          </Button>
        }
      />
    </PageShell>
  );
}
