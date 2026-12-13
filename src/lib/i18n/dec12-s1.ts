import type { Locale } from "@/lib/i18n/config";

/**
 * Copy added for the client's 12 Dec ticket (quick fixes stream), in the six
 * languages, in the formal address the app uses.
 *
 * 7-day wins on Home (components/dashboard/overview-cards.tsx): every
 * "Published" row used to say "First published to your website this week".
 * Now each says when it went live, in the reader's own time zone, and how
 * when that is known for sure. "{date}" is a short weekday + day + month.
 */
export type Dec12S1Copy = {
  winLiveSince: string;
  /** Appended after " · " when RepGet's own delivery put the article live. */
  winByRepget: string;
};

export const DEC12_S1_COPY: Record<Locale, Dec12S1Copy> = {
  en: {
    winLiveSince: "Live since {date}",
    winByRepget: "published by RepGet",
  },
  es: {
    winLiveSince: "En línea desde el {date}",
    winByRepget: "publicado por RepGet",
  },
  fr: {
    winLiveSince: "En ligne depuis le {date}",
    winByRepget: "publié par RepGet",
  },
  it: {
    winLiveSince: "Online dal {date}",
    winByRepget: "pubblicato da RepGet",
  },
  de: {
    winLiveSince: "Online seit {date}",
    winByRepget: "veröffentlicht von RepGet",
  },
  ro: {
    winLiveSince: "Online din {date}",
    winByRepget: "publicat de RepGet",
  },
};

/** The weekday, day and month of a "Live since" date ("Tue 9 Dec"). */
export const WIN_DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
