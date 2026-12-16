import Link from "next/link";
import type { ReactNode } from "react";

import { localePath, type Locale } from "@/lib/i18n/config";

import { StoryLink } from "./story-link";

/*
 * Links inside the case study's plain texts (an answer, a monthly update):
 * [words](#original-report), [words](/sign-up), [words](https://...), and an
 * https:// address written on its own. Everything else, HTML included, is
 * text: these are typed in Admin.
 */
const LINK = /\[([^\][]+)\]\((#[\w-]+|\/(?!\/)[^\s()]*|https:\/\/[^\s()]+)\)|(https:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?'"])/g;

/** The text with its links as plain words, for structured data. */
export function plainText(text: string): string {
  return text.replace(LINK, (whole, words: string | undefined) => words ?? whole);
}

export function InlineText({ text, locale, newTab }: { text: string; locale: Locale; newTab: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const at = match.index;
    if (at > last) out.push(text.slice(last, at));
    const words = match[1] ?? match[3];
    const href = match[2] ?? match[3];
    if (href.startsWith("#")) {
      out.push(
        <StoryLink key={at} to={href.slice(1)}>
          {words}
        </StoryLink>,
      );
    } else if (href.startsWith("/")) {
      out.push(
        <Link key={at} href={localePath(locale, href)}>
          {words}
        </Link>,
      );
    } else {
      out.push(
        <a key={at} href={href} target="_blank" rel="noopener">
          {words}
          <span className="sr-only"> {newTab}</span>
        </a>,
      );
    }
    last = at + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
