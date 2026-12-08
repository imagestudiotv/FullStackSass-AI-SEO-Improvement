import type { Locale } from "@/lib/i18n/config";

/**
 * The public site's error screen (components/site-error-panel.tsx), in each
 * language. Small and on its own, so the screen does not load messages.ts.
 */
export type SiteErrorCopy = {
  title: string;
  message: string;
  /** "{ref}": the error's reference (digest), for support. */
  reference: string;
  retry: string;
  home: string;
};

export const SITE_ERROR_COPY: Record<Locale, SiteErrorCopy> = {
  en: {
    title: "Something went wrong",
    message: "This page could not be loaded. Trying again usually works.",
    reference: "If it keeps happening, quote reference {ref} to support.",
    retry: "Try again",
    home: "Go to homepage",
  },
  es: {
    title: "Algo ha fallado",
    message: "No se ha podido cargar esta página. Volver a intentarlo suele funcionar.",
    reference: "Si vuelve a ocurrir, indica la referencia {ref} al soporte.",
    retry: "Intentar de nuevo",
    home: "Ir a la página de inicio",
  },
  fr: {
    title: "Un problème est survenu",
    message: "Cette page n’a pas pu être chargée. Réessayer fonctionne généralement.",
    reference: "Si cela se reproduit, indiquez la référence {ref} au support.",
    retry: "Réessayer",
    home: "Aller à l’accueil",
  },
  it: {
    title: "Qualcosa è andato storto",
    message: "Non è stato possibile caricare questa pagina. Di solito riprovare funziona.",
    reference: "Se succede ancora, comunica al supporto il riferimento {ref}.",
    retry: "Riprova",
    home: "Vai alla home",
  },
  de: {
    title: "Etwas ist schiefgelaufen",
    message: "Diese Seite konnte nicht geladen werden. Ein neuer Versuch hilft meistens.",
    reference: "Wenn es wieder passiert, nenne dem Support die Referenz {ref}.",
    retry: "Erneut versuchen",
    home: "Zur Startseite",
  },
  ro: {
    title: "Ceva nu a mers bine",
    message: "Această pagină nu a putut fi încărcată. De obicei, o nouă încercare rezolvă problema.",
    reference: "Dacă se repetă, comunică echipei de suport referința {ref}.",
    retry: "Încearcă din nou",
    home: "Mergi la pagina principală",
  },
};
