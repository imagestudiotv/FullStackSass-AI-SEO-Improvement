import { ArrowRight, Coins, Globe, Lock, Paintbrush, Users, Wrench, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { PointsBox, PointsCard } from "@/components/points/points-box";
import type { Locale } from "@/lib/i18n/config";
import { featuresPageCopy } from "@/lib/i18n/features-page";
import { format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { NETWORK_JOIN_COPY } from "@/lib/i18n/network-join";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import { feedPath } from "@/lib/club/links";
import { LOCKED_VIEW } from "@/lib/plans/locked-copy";
import { LOCKED_TOOLS, lockedToolHref } from "@/lib/plans/locked-tools";
import { websiteProjectsHref } from "@/lib/website-projects/shared";

/**
 * The dashboard of a website that is in the Network without a plan
 * (19 December 2026 ticket): what is open for it, its points, and every tool
 * a plan would add. Reads nothing of the website beyond its address.
 */
export function NetworkHome({ websiteId, domain, locale, nav, improvementsOn }: { websiteId: string; domain: string; locale: Locale; nav: Messages["app"]["nav"]; improvementsOn: boolean }) {
  const copy = NETWORK_JOIN_COPY[locale].locked;
  const projects = WEBSITE_PROJECT_COPY[locale].addons;
  const features = featuresPageCopy(locale).features;
  const open: { key: string; icon: LucideIcon; title: string; body: string; href: string }[] = [
    { key: "feed", icon: Users, ...copy.open.feed, href: feedPath(locale) },
    // The one look RepGet takes by itself while it is switched on; else the request, as everywhere (lib/opportunities/nav.ts).
    {
      key: "improvements",
      icon: Wrench,
      title: projects.improvements.name,
      body: improvementsOn ? copy.open.improvements : projects.improvements.description,
      href: improvementsOn ? `/websites/${websiteId}/improvements` : websiteProjectsHref("improvements"),
    },
    { key: "redesign", icon: Paintbrush, title: projects.redesign.name, body: copy.open.redesign, href: websiteProjectsHref("redesign") },
    { key: "new", icon: Globe, title: projects.new.name, body: copy.open.website, href: websiteProjectsHref("new") },
    { key: "earn", icon: Coins, ...copy.open.earn, href: "/earn-credits" },
  ];
  return (
    <div className="space-y-8" data-network-home>
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">{copy.homeTitle}</h1>
          <p className="mt-1.5 max-w-prose text-[15px] leading-6 text-muted-foreground">{format(copy.homeBody, { domain })}</p>
        </div>
        <Image src="/images/network/gecko.webp" alt="" width={84} height={84} className="-mb-2 h-auto w-16 shrink-0 max-sm:hidden sm:w-[84px]" />
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-8">
          <div className="xl:hidden">
            <PointsCard locale={locale} />
          </div>
          <section aria-labelledby="open-tools">
            <h2 id="open-tools" className="text-lg font-semibold tracking-tight">
              {copy.openTitle}
            </h2>
            <ul className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card">
              {open.map(({ key, icon: Icon, title, body, href }) => (
                <li key={key}>
                  <Link href={href} className="group flex items-center gap-4 p-4 transition-colors hover:bg-accent/50 sm:px-5">
                    <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{title}</span>
                      <span className="mt-0.5 block text-sm leading-6 text-pretty text-muted-foreground">{body}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="plan-tools">
            <h2 id="plan-tools" className="text-lg font-semibold tracking-tight">
              {copy.toolsTitle}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{copy.toolsBody}</p>
            <ul className="mt-3 grid gap-x-8 rounded-2xl border bg-card px-4 sm:grid-cols-2 sm:px-5">
              {LOCKED_TOOLS.map((tool) => (
                <li key={tool} className="border-b last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0">
                  <Link href={lockedToolHref(tool, websiteId)} className="group flex items-start gap-3 py-3.5">
                    <Lock className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold group-hover:text-primary">{nav[LOCKED_VIEW[tool].name]}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{features[LOCKED_VIEW[tool].feature].title}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="max-xl:hidden">
          <PointsBox locale={locale} />
        </div>
      </div>
    </div>
  );
}
