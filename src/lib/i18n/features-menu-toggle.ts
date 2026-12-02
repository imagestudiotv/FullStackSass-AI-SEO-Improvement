import type { Locale } from "@/lib/i18n/config";

/**
 * The name of the arrow beside "Features" in the site's menu (client,
 * 2026-12-02, repget-menu-preview (1).html): "Features" itself now opens the
 * /features page, the arrow opens and closes the Features menu.
 *
 * Small and on its own so the header (a client component) carries five short
 * strings, not a dictionary. A language not listed here reads the English.
 */
const WORDS: Partial<Record<Locale, string>> & { en: string } = {
  en: "Show the Features menu",
  es: "Mostrar el menú de Funciones",
  fr: "Afficher le menu Fonctionnalités",
  it: "Mostra il menu Funzioni",
  de: "Menü Funktionen anzeigen",
  ro: "Afișați meniul Funcționalități",
};

export function featuresMenuToggleLabel(locale: Locale): string {
  return WORDS[locale] ?? WORDS.en;
}
