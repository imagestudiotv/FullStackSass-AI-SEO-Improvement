import { ARTICLE_TABLE_CLASSES } from "@/lib/articles/table-styles";

/**
 * How the article body reads in Preview.
 *
 * Explicit descendant selectors (the typography plugin is not installed, so
 * `prose` did nothing): every element the sanitiser keeps - h2 to h6, lists,
 * quotes, code, rules, tables, images - is styled, matching the editor's own
 * styles so the two tabs agree. Headings keep their ids (the contents list
 * links to them) and clear the sticky app header when jumped to. Wide tables
 * and code scroll inside their own box; long words and URLs wrap; the page
 * itself never scrolls sideways.
 */
export const ARTICLE_BODY_CLASSES = [
  ARTICLE_TABLE_CLASSES,
  "min-w-0 text-[15px] leading-7 text-foreground wrap-anywhere",
  "[&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:scroll-mt-20 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight",
  "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:scroll-mt-20 [&_h3]:text-lg [&_h3]:font-semibold",
  "[&_h4]:mt-5 [&_h4]:mb-2 [&_h4]:scroll-mt-20 [&_h4]:text-base [&_h4]:font-semibold",
  "[&_h5]:mt-4 [&_h5]:scroll-mt-20 [&_h5]:font-semibold [&_h6]:mt-4 [&_h6]:scroll-mt-20 [&_h6]:font-semibold",
  "[&_p]:my-4",
  "[&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1.5",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_blockquote]:my-5 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px]",
  "[&_pre]:my-5 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-4",
  "[&_hr]:my-8",
  "[&_img]:mx-auto [&_img]:my-6 [&_img]:block [&_img]:h-auto [&_img]:max-h-[30rem] [&_img]:w-auto [&_img]:max-w-[min(100%,36rem)] [&_img]:rounded-lg [&_img]:border [&_img]:object-contain",
].join(" ");
