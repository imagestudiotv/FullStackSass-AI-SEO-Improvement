import type { Locale } from "./config";

/**
 * The Network's words of Daniel's 22 December 2026 ticket. Browser-safe.
 * Formal address and simple words, as the rest of the Network. "one|many"
 * (Romanian "one|few|other") templates are read by plural() (format.ts).
 */
export type Dec22NetworkCopy = {
  edit: {
    /** The server refused an edit after the window ({minutes}). */
    closed: string;
    /** Under "Edit post" in the post's menu ({n} minutes left). */
    left: string;
  };
};

export const DEC22_NETWORK_COPY: Record<Locale, Dec22NetworkCopy> = {
  en: {
    edit: {
      closed: "A post can be edited only in the first {minutes} minutes after it is published.",
      left: "You can edit it for 1 more minute.|You can edit it for {n} more minutes.",
    },
  },
  es: {
    edit: {
      closed: "Una publicación solo se puede editar durante los primeros {minutes} minutos después de publicarla.",
      left: "Puede editarla durante 1 minuto más.|Puede editarla durante {n} minutos más.",
    },
  },
  fr: {
    edit: {
      closed: "Une publication ne peut être modifiée que pendant les {minutes} premières minutes après sa publication.",
      left: "Vous pouvez encore la modifier pendant 1 minute.|Vous pouvez encore la modifier pendant {n} minutes.",
    },
  },
  it: {
    edit: {
      closed: "Un post si può modificare solo nei primi {minutes} minuti dopo la pubblicazione.",
      left: "Può modificarlo ancora per 1 minuto.|Può modificarlo ancora per {n} minuti.",
    },
  },
  de: {
    edit: {
      closed: "Ein Beitrag kann nur in den ersten {minutes} Minuten nach der Veröffentlichung bearbeitet werden.",
      left: "Sie können ihn noch 1 Minute lang bearbeiten.|Sie können ihn noch {n} Minuten lang bearbeiten.",
    },
  },
  ro: {
    edit: {
      closed: "O postare poate fi modificată doar în primele {minutes} minute după publicare.",
      left: "O mai puteți modifica încă 1 minut.|O mai puteți modifica încă {n} minute.|O mai puteți modifica încă {n} de minute.",
    },
  },
};
