import {
  ArrowRight,
  BarChart3,
  Bot,
  FileText,
  Link2,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { businessInitial } from "@/lib/blog/business";
import { CUSTOMER_STORIES_COPY } from "@/lib/i18n/blog-engagement";
import { localePath, type Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { SUCCESS_STORY_COPY } from "@/lib/i18n/success-stories";
import { CASE_STUDY_COPY, CASE_STUDY_PATH, IMAGE_STUDIO } from "@/lib/marketing/case-study-image-studio";
import { TRIAL_DAYS } from "@/lib/plans/features";
import { withCopy, type LocaleCopy } from "@/lib/success-stories/image-studio-copy";
import { imageStudioDefaults } from "@/lib/success-stories/image-studio-defaults";
import { fallbackLang, inLocale, type CaseStudySettings } from "@/lib/success-stories/image-studio-fields";
import type { StoryCard } from "@/lib/success-stories/order";

/**
 * Success stories.
 *
 * Case studies with real numbers, never invented ones: a fabricated testimonial
 * is the fastest way to lose the first real customer, and the first person to
 * recognise a made-up business is usually the one you most wanted to keep.
 *
 * The first is Image Studio (client, 2026-10-15), a live case study that says
 * it shares an owner with RepGet (lib/marketing/case-study-image-studio.ts):
 * its card leads the page, ALWAYS (client, 2026-11-19: "imagestudio website
 * will be always first stable fixed"). Then every other customer story -
 * the blog's and those from Admin -> Success stories - in the one order
 * lib/success-stories/order.ts keeps for every page. Below them, what every case study reports - things
 * the product genuinely measures and shows in a dashboard - and what the first
 * months honestly look like, then the invitation to be the next one.
 *
 * Copy comes from the dictionary, like the about and FAQ pages, so /es, /fr,
 * /it and /de render this same component in their own language rather than
 * drifting into five separate pages.
 */

/**
 * Icons stay in code while the words live in the dictionary: an icon is not
 * translatable, and putting a component name in a messages file would mean a
 * translator could break the build with a typo.
 *
 * Order matches `results` in the dictionary. A missing icon falls back rather
 * than throwing, so adding a fifth result cannot take the page down.
 */
const RESULT_ICONS: LucideIcon[] = [BarChart3, Bot, FileText, Link2];

export function SuccessStoriesContent({
  t,
  locale,
  stories = [],
  imageStudio,
  imageStudioCopy,
}: {
  t: Messages;
  locale: Locale;
  /** Image Studio's figures and dates from Admin -> Success stories -> Image Studio (lib/success-stories/image-studio-read.ts); none: the October ones. The card shows the figures ticked for the homepage card, with the page's labels. */
  imageStudio?: CaseStudySettings;
  /** Image Studio's page text changed in the admin, in this language (its card's words; image-studio-copy.ts). */
  imageStudioCopy?: LocaleCopy;
  /** The stories after Image Studio's, in order (lib/success-stories/stories.ts otherStoryCards). */
  stories?: StoryCard[];
}) {
  const copy = t.successStories;
  const more = SUCCESS_STORY_COPY[locale];
  const byline = CUSTOMER_STORIES_COPY[locale];
  const study = withCopy(CASE_STUDY_COPY[locale], imageStudioCopy);
  const caseStudy = imageStudio ?? imageStudioDefaults();
  const cardFigures = caseStudy.figures
    .filter((figure) => figure.onCard)
    .map((figure) => ({ value: figure.value, label: inLocale(figure.label, locale), lang: fallbackLang(figure.label, locale) }));
  const day = (iso: string) =>
    formatDate(new Date(`${iso}T00:00:00Z`), locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="px-4 py-16">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">
          {copy.eyebrow}
        </p>
        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {copy.title}
        </h1>
        <p className="mt-5 max-w-2xl text-muted-foreground">{copy.intro}</p>

        {/* The case studies; one so far. */}
        <article className="mt-12 rounded-2xl border bg-card p-6 sm:p-8">
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{study.card.label}</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">Image Studio</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">{study.card.summary}</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-3">
            {cardFigures.map((figure, index) => (
              <div key={index} className="flex flex-col-reverse gap-0.5">
                <dt lang={figure.lang} className="text-sm text-muted-foreground">
                  {figure.label}
                </dt>
                <dd className="font-mono text-2xl font-medium tabular-nums">{figure.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              {format(study.card.meta, { start: day(IMAGE_STUDIO.started), updated: day(caseStudy.updatedOn) })}
            </p>
            <Button asChild>
              <Link href={localePath(locale, CASE_STUDY_PATH)}>
                {study.card.cta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </article>

        {/* Every other story, after Image Studio's (lib/success-stories/order.ts). */}
        {stories.length > 0 ? (
          <section aria-labelledby="more-stories" className="mt-12">
            <h2 id="more-stories" className="text-2xl font-semibold tracking-tight">
              {more.moreTitle}
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {stories.map((story) => (
                <li key={story.id} className="flex flex-col rounded-2xl border bg-card p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-background">
                      {story.logoUrl ? (
                        <Image src={story.logoUrl} alt={format(byline.logoLabel, { name: story.name })} width={48} height={48} sizes="48px" className="size-full object-cover" />
                      ) : (
                        <span className="text-lg font-semibold text-primary" role="img" aria-label={format(byline.logoLabel, { name: story.name })}>
                          {businessInitial(story.name)}
                        </span>
                      )}
                    </span>
                    <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">
                      {story.name} · {story.label ?? byline.byline}
                    </p>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-balance">
                    <Link href={story.href} className="hover:underline">
                      {story.title}
                    </Link>
                  </h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{story.description}</p>
                  <Link
                    href={story.href}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                    aria-label={format(byline.openStory, { name: story.name })}
                  >
                    {more.readStory}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* What the dashboard reports. Everything here is a real feature. */}
        <h2 className="mt-16 text-2xl font-semibold tracking-tight">{copy.resultsTitle}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {copy.results.map((result, index) => {
            const Icon = RESULT_ICONS[index] ?? BarChart3;
            return (
              <Card key={result.label}>
                <CardContent className="py-6">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10">
                    <Icon className="size-5 text-primary" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold">{result.label}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {result.body}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <h2 className="mt-16 text-2xl font-semibold tracking-tight">
          {copy.timelineTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {copy.timelineIntro}
        </p>

        <ol className="mt-8 space-y-4">
          {copy.timeline.map((step) => (
            <li
              key={step.when}
              className="flex flex-col gap-1 rounded-xl border bg-card p-5 sm:flex-row sm:gap-6"
            >
              <span className="shrink-0 text-sm font-semibold text-primary sm:w-40">
                {step.when}
              </span>
              <span className="text-sm text-muted-foreground">{step.body}</span>
            </li>
          ))}
        </ol>

        {/*
          The invitation, which is the point of the page as it stands. Someone
          reading a case-study page is deciding whether to trust us; the honest
          move is to ask them in rather than pretend the section is full.
        */}
        <div className="mt-16 rounded-2xl border bg-muted/40 p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-balance">
            {copy.ctaTitle}
          </h2>
          {/* The offer checkout applies (lib/plans/features.ts); a price written here outlived its offer (it said EUR 1). */}
          <p className="mt-3 max-w-2xl text-muted-foreground">{format(copy.ctaBody, { days: TRIAL_DAYS })}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link href={localePath(locale, "/audit")}>
                {copy.ctaPrimary}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={localePath(locale, "/pricing")}>{copy.ctaSecondary}</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
