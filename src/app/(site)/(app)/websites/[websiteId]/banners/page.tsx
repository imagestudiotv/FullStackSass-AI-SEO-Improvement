import { Download, ImageIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { getAppMessages } from "@/lib/i18n/app-locale";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { monthlyBannerPageCopy } from "@/lib/i18n/monthly-banner";
import { monthStart } from "@/lib/monthly-banner/rules";
import { bannerImagePath, bannersForWebsite } from "@/lib/monthly-banner/store";
import { monthlyBannerEnabled } from "@/lib/monthly-banner/switch";
import { requireWebsitePage } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/websites/[websiteId]/banners">): Promise<Metadata> {
  const { websiteId } = await params;
  const { userId } = await requireWebsitePage(websiteId);
  const { locale } = await getAppMessages(userId);
  return { title: monthlyBannerPageCopy(locale).title };
}

const monthName = (month: string, locale: Locale) => formatDate(monthStart(month), locale, { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The website's monthly banners (client, 22 Dec 2026; docs/monthly-banner.md), where the monthly email's button
 * leads: this month's in both sizes, to download, and the earlier months'. The owner's: a person invited to the one
 * website sees a note. Free of requirePlan: a website that left its plan keeps the banners it was given.
 */
export default async function WebsiteBannersPage({ params }: PageProps<"/websites/[websiteId]/banners">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { locale } = await getAppMessages(ctx.userId);
  const copy = monthlyBannerPageCopy(locale);
  const owner = ctx.access === "owner";
  const banners = owner ? await bannersForWebsite(ctx.site.id) : [];
  // Only the empty page says whether one is coming.
  const enabled = owner && banners.length === 0 ? await monthlyBannerEnabled() : false;
  const domain = ctx.site.domain.replace(/^www\./i, "");
  const header = <PageHeader title={copy.title} description={format(copy.description, { domain })} />;

  if (!owner || banners.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={ImageIcon}
          title={owner ? copy.emptyTitle : copy.title}
          description={owner ? (enabled ? copy.emptyBody : copy.emptyBodyOff) : copy.ownerOnly}
          className="bg-card"
        />
      </div>
    );
  }

  const [latest, ...earlier] = banners;
  const latestMonth = monthName(latest.month, locale);
  const alt = (brand: string, month: string) => format(copy.alt, { brand, month });

  return (
    <div className="space-y-6">
      {header}

      <section aria-labelledby="banner-latest" className="space-y-5 rounded-xl border bg-card p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-6">
        <h2 id="banner-latest" className="text-base font-semibold sm:text-lg">
          {format(copy.thisMonth, { month: latestMonth })}
        </h2>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,16fr)_minmax(0,9fr)]">
          <figure className="space-y-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- a PNG drawn by our own route for this owner, not an optimisable asset */}
            <img
              src={bannerImagePath(latest.id, "wide") ?? ""}
              alt={alt(latest.brandName, latestMonth)}
              width={1200}
              height={675}
              className="h-auto w-full rounded-lg border"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>{copy.wide}</span>
              <Button asChild size="sm">
                <a href={bannerImagePath(latest.id, "wide", { download: true }) ?? ""} download>
                  <Download aria-hidden="true" />
                  {copy.download}
                </a>
              </Button>
            </figcaption>
          </figure>
          <figure className="space-y-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- a PNG drawn by our own route for this owner, not an optimisable asset */}
            <img
              src={bannerImagePath(latest.id, "square") ?? ""}
              alt={alt(latest.brandName, latestMonth)}
              width={1080}
              height={1080}
              className="h-auto w-full max-w-sm rounded-lg border lg:max-w-none"
            />
            <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>{copy.square}</span>
              <Button asChild size="sm" variant="outline">
                <a href={bannerImagePath(latest.id, "square", { download: true }) ?? ""} download>
                  <Download aria-hidden="true" />
                  {copy.download}
                </a>
              </Button>
            </figcaption>
          </figure>
        </div>
        <div className="space-y-2 border-t pt-4 text-sm text-muted-foreground">
          <p>{copy.ideas}</p>
          <p className="max-w-3xl">
            {copy.wordsNote}{" "}
            <Link href={`/websites/${ctx.site.id}/publishing#banner-header-headline`} className="font-medium text-foreground underline underline-offset-2">
              {copy.settingsLink}
            </Link>
          </p>
        </div>
      </section>

      {earlier.length > 0 ? (
        <section aria-labelledby="banner-earlier" className="space-y-3">
          <h2 id="banner-earlier" className="text-base font-semibold">
            {copy.earlier}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {earlier.map((banner) => {
              const name = monthName(banner.month, locale);
              return (
                <li key={banner.id} className="space-y-2 rounded-xl border bg-card p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a PNG drawn by our own route for this owner, not an optimisable asset */}
                  <img
                    src={bannerImagePath(banner.id, "wide") ?? ""}
                    alt={alt(banner.brandName, name)}
                    width={1200}
                    height={675}
                    loading="lazy"
                    className="h-auto w-full rounded-md border"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="flex gap-3">
                      <a href={bannerImagePath(banner.id, "wide", { download: true }) ?? ""} download aria-label={`${copy.download} ${name}, 1200 × 675`} className="underline underline-offset-2">
                        1200 × 675
                      </a>
                      <a href={bannerImagePath(banner.id, "square", { download: true }) ?? ""} download aria-label={`${copy.download} ${name}, 1080 × 1080`} className="underline underline-offset-2">
                        1080 × 1080
                      </a>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
