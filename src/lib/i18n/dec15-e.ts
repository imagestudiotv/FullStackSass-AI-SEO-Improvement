import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's words added by the 15 Dec 2026 bug fixes (stream E, live test of /post/<id>):
 *  - `comments.deleted`: the toast after deleting one's own comment (it leaves the thread at once).
 * Formal address like the rest of the app (usted / vous / Lei / Sie / dumneavoastră).
 */
export type Dec15ECopy = {
  comments: { deleted: string };
};

export const DEC15_E_COPY: Record<Locale, Dec15ECopy> = {
  en: { comments: { deleted: "Comment deleted" } },
  es: { comments: { deleted: "Comentario eliminado" } },
  fr: { comments: { deleted: "Commentaire supprimé" } },
  it: { comments: { deleted: "Commento eliminato" } },
  de: { comments: { deleted: "Kommentar gelöscht" } },
  ro: { comments: { deleted: "Comentariu șters" } },
};
