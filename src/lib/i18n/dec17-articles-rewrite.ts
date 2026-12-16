import type { Locale } from "@/lib/i18n/config";

/**
 * What a customer is told when a refresh or rewrite did not replace their
 * article, because somebody changed or approved it while RepGet was writing
 * (lib/articles/rewrite-context.ts keepCurrentText).
 */
export type TextKeptNotice = { title: string; body: string };

const TEXT_KEPT: Record<Locale, TextKeptNotice> = {
  en: {
    title: "Your article was not rewritten",
    body: "It was changed or approved while RepGet was writing the new version, so the current text was kept. Start the rewrite again if you still want it.",
  },
  es: {
    title: "Su artículo no se ha reescrito",
    body: "Se modificó o se aprobó mientras RepGet escribía la nueva versión, así que se ha conservado el texto actual. Si todavía quiere reescribirlo, vuelva a iniciarlo.",
  },
  fr: {
    title: "Votre article n’a pas été réécrit",
    body: "Il a été modifié ou approuvé pendant que RepGet rédigeait la nouvelle version : le texte actuel a donc été conservé. Relancez la réécriture si vous la souhaitez toujours.",
  },
  it: {
    title: "Il Suo articolo non è stato riscritto",
    body: "È stato modificato o approvato mentre RepGet scriveva la nuova versione, quindi il testo attuale è stato mantenuto. Se desidera ancora riscriverlo, avvii di nuovo la riscrittura.",
  },
  de: {
    title: "Ihr Artikel wurde nicht neu geschrieben",
    body: "Er wurde geändert oder freigegeben, während RepGet die neue Version schrieb. Deshalb blieb der aktuelle Text erhalten. Starten Sie das Umschreiben erneut, wenn Sie es weiterhin möchten.",
  },
  ro: {
    title: "Articolul dumneavoastră nu a fost rescris",
    body: "A fost modificat sau aprobat în timp ce RepGet scria noua versiune, așa că textul actual a fost păstrat. Porniți din nou rescrierea dacă o mai doriți.",
  },
};

export function textKeptNotice(locale: Locale): TextKeptNotice {
  return TEXT_KEPT[locale] ?? TEXT_KEPT.en;
}
