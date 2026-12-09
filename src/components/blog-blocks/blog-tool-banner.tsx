import Image from "next/image";
import Link from "next/link";

import { toolBannerVariant, type BannerPost } from "@/lib/blog/tool-banner";
import { TOOL_BANNER_COPY, TOOL_BANNER_PATHS } from "@/lib/i18n/blog-page-blocks";
import { localePath, type Locale } from "@/lib/i18n/config";

import styles from "./blog-tool-banner.module.css";

/**
 * The tool banner right after a post's short answer (Daniel, 2026-12-02,
 * shot1 + repget-blog-banner.html): the RepGet Network on posts about AI
 * search (the AI Crawler Checker until 2026-12-08), the free website audit on
 * the rest (lib/blog/tool-banner.ts), in the post's language, leading to that
 * language's page.
 */
export function BlogToolBanner({ post, locale }: { post: BannerPost; locale: Locale }) {
  const variant = toolBannerVariant(post);
  const copy = TOOL_BANNER_COPY[locale][variant];
  return (
    <aside className={styles.offer} aria-label={`RepGet ${copy.label}`} data-variant={variant}>
      <div className={styles.card}>
        <div className={styles.art} aria-hidden="true">
          <span className={styles.scope}>
            <span className={styles.dot} />
            <Image className={styles.mark} src="/images/repget-mark.png" alt="" width={160} height={160} sizes="80px" />
          </span>
          <span className={styles.domain}>repget.com</span>
        </div>
        <div className={styles.body}>
          <p className={styles.label}>{copy.label}</p>
          <p className={styles.title}>{copy.title}</p>
          <p className={styles.desc}>{copy.description}</p>
          <div className={styles.actions}>
            <Link className={styles.link} href={localePath(locale, TOOL_BANNER_PATHS[variant])} prefetch={false}>
              {copy.action}
            </Link>
            <span className={styles.note}>{copy.note}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
