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
  mention: {
    /** The suggestions list's name for screen readers. */
    list: string;
    searching: string;
    none: string;
    /** Under the text boxes that take mentions. */
    hint: string;
    /** The notification ({name}: the business that mentioned). */
    notice: string;
    inPost: string;
    inComment: string;
  };
};

export const DEC22_NETWORK_COPY: Record<Locale, Dec22NetworkCopy> = {
  en: {
    edit: {
      closed: "A post can be edited only in the first {minutes} minutes after it is published.",
      left: "You can edit it for 1 more minute.|You can edit it for {n} more minutes.",
    },
    mention: {
      list: "Businesses to mention",
      searching: "Searching…",
      none: "No business found.",
      hint: "Type @ and a business name to mention it.",
      notice: "{name} mentioned you",
      inPost: "In a post.",
      inComment: "In a comment.",
    },
  },
  es: {
    edit: {
      closed: "Una publicación solo se puede editar durante los primeros {minutes} minutos después de publicarla.",
      left: "Puede editarla durante 1 minuto más.|Puede editarla durante {n} minutos más.",
    },
    mention: {
      list: "Negocios para mencionar",
      searching: "Buscando…",
      none: "No se encontró ningún negocio.",
      hint: "Escriba @ y el nombre de un negocio para mencionarlo.",
      notice: "{name} le ha mencionado",
      inPost: "En una publicación.",
      inComment: "En un comentario.",
    },
  },
  fr: {
    edit: {
      closed: "Une publication ne peut être modifiée que pendant les {minutes} premières minutes après sa publication.",
      left: "Vous pouvez encore la modifier pendant 1 minute.|Vous pouvez encore la modifier pendant {n} minutes.",
    },
    mention: {
      list: "Entreprises à mentionner",
      searching: "Recherche…",
      none: "Aucune entreprise trouvée.",
      hint: "Tapez @ et le nom d’une entreprise pour la mentionner.",
      notice: "{name} vous a mentionné",
      inPost: "Dans une publication.",
      inComment: "Dans un commentaire.",
    },
  },
  it: {
    edit: {
      closed: "Un post si può modificare solo nei primi {minutes} minuti dopo la pubblicazione.",
      left: "Può modificarlo ancora per 1 minuto.|Può modificarlo ancora per {n} minuti.",
    },
    mention: {
      list: "Attività da menzionare",
      searching: "Ricerca…",
      none: "Nessuna attività trovata.",
      hint: "Scriva @ e il nome di un’attività per menzionarla.",
      notice: "{name} l’ha menzionata",
      inPost: "In un post.",
      inComment: "In un commento.",
    },
  },
  de: {
    edit: {
      closed: "Ein Beitrag kann nur in den ersten {minutes} Minuten nach der Veröffentlichung bearbeitet werden.",
      left: "Sie können ihn noch 1 Minute lang bearbeiten.|Sie können ihn noch {n} Minuten lang bearbeiten.",
    },
    mention: {
      list: "Unternehmen zum Erwähnen",
      searching: "Suche…",
      none: "Kein Unternehmen gefunden.",
      hint: "Tippen Sie @ und den Namen eines Unternehmens, um es zu erwähnen.",
      notice: "{name} hat Sie erwähnt",
      inPost: "In einem Beitrag.",
      inComment: "In einem Kommentar.",
    },
  },
  ro: {
    edit: {
      closed: "O postare poate fi modificată doar în primele {minutes} minute după publicare.",
      left: "O mai puteți modifica încă 1 minut.|O mai puteți modifica încă {n} minute.|O mai puteți modifica încă {n} de minute.",
    },
    mention: {
      list: "Afaceri de menționat",
      searching: "Se caută…",
      none: "Nu s-a găsit nicio afacere.",
      hint: "Scrieți @ și numele unei afaceri pentru a o menționa.",
      notice: "{name} v-a menționat",
      inPost: "Într-o postare.",
      inComment: "Într-un comentariu.",
    },
  },
};
