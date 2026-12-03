import Image from "next/image";
import Link from "next/link";

import { BLOG_CONTACT, BLOG_CONTACT_COPY } from "@/lib/i18n/blog-page-blocks";
import { localePath, type Locale } from "@/lib/i18n/config";

import styles from "./blog-contact.module.css";

/**
 * "Let's talk about your website." after a post's FAQ and before its
 * comments (Daniel, 2026-12-02: repget-blog-footer (1).html), in the post's
 * language. The address and the reply-time line are BLOG_CONTACT
 * (lib/i18n/blog-page-blocks.ts): one place to change them.
 */
export function BlogContact({ locale }: { locale: Locale }) {
  const copy = BLOG_CONTACT_COPY[locale];
  return (
    <aside className={styles.contact} aria-label={copy.label}>
      <div className={styles.layout}>
        <div className={styles.intro}>
          {/* The wordmark, 2757x690. */}
          <Image className={styles.brand} src="/images/repget-logo.png" alt="RepGet" width={95} height={24} sizes="95px" />
          <p className={styles.title}>{copy.title}</p>
          <p className={styles.caption}>{copy.caption}</p>
        </div>
        <div className={styles.well}>
          <div className={styles.card}>
            <p className={styles.team}>
              <span className={styles.icon} aria-hidden="true" />
              {copy.team}
            </p>
            <a className={styles.email} href={`mailto:${BLOG_CONTACT.email}`}>
              {BLOG_CONTACT.email}
            </a>
            <p className={styles.reply}>{BLOG_CONTACT.replyTime[locale]}</p>
            <div className={styles.formRow}>
              <Link className={styles.form} href={localePath(locale, "/contact")} prefetch={false}>
                {copy.form} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
