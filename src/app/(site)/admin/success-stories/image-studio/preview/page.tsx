import Link from "next/link";

import { getImageStudioStoryAdmin } from "@/lib/admin/image-studio-story";
import { DEFAULT_LOCALE, isLocale, LOCALE_NAMES, LOCALES } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";
import { CaseStudyPage } from "@/app/(marketing)/success-stories/image-studio/case-study";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preview Image Studio success story" };

/**
 * The Image Studio case study as its public page will draw it, in any
 * language (?lang=it), draft monthly updates included and marked - for
 * administrators only (the admin layout's guard and getImageStudioStoryAdmin's),
 * never indexed (the admin layout's robots).
 */
export default async function AdminImageStudioPreviewPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const locale = lang && isLocale(lang) ? lang : DEFAULT_LOCALE;
  const story = await getImageStudioStoryAdmin();
  return (
    <div>
      <nav aria-label="Preview language" className="mx-auto flex max-w-3xl flex-wrap items-center gap-1.5 px-4 pt-2 text-sm">
        <span className="mr-1 text-muted-foreground">Preview in</span>
        {LOCALES.map((option) => (
          <Link
            key={option}
            href={`/admin/success-stories/image-studio/preview?lang=${option}`}
            aria-current={option === locale ? "page" : undefined}
            className={cn("rounded-md border px-2 py-1", option === locale ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {LOCALE_NAMES[option]}
          </Link>
        ))}
      </nav>
      <CaseStudyPage locale={locale} story={story} preview />
    </div>
  );
}
