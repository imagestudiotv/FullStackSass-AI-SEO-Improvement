import Link from "next/link";

import { localePath, type Locale } from "@/lib/i18n/config";
import { BLOG_SIGNUP_COPY } from "@/lib/i18n/blog-signup-strip";

import styles from "./blog-signup-strip.module.css";

/**
 * "Get found with RepGet." at the end of every blog post, below "Keep
 * reading" (Daniel, 2026-12-02, ticket point 6: repget-compact-blog-cta (2).html),
 * in the post's language. It replaces the homepage's closing banner there;
 * the homepage, the blog's lists and the author pages keep that one. The
 * button goes to sign-up through localePath, as that banner's does; sign-up
 * takes its language from the page the reader came from.
 */
export function BlogSignupStrip({ locale }: { locale: Locale }) {
  const copy = BLOG_SIGNUP_COPY[locale];
  return (
    <div className={styles.wrap}>
      <aside className={styles.strip} aria-label={copy.label}>
        <div className={styles.inner}>
          <div className={styles.copy}>
            <p className={styles.title}>
              {copy.titleLead} <span>{copy.titleAccent}</span>
            </p>
            <p className={styles.desc}>{copy.description}</p>
          </div>
          <Link className={styles.cta} href={localePath(locale, "/sign-up")} prefetch={false}>
            {copy.action} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </aside>
    </div>
  );
}
