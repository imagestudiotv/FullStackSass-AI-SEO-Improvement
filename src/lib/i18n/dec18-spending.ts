import type { Locale } from "@/lib/i18n/config";

/**
 * Article length by plan, and what is said while a service takes no new paid
 * work (Admin > Spending). Formal address. The numbers come from
 * lib/articles/article-length.ts, never from here.
 */
export type Dec18SpendingCopy = {
  /** The length choice of a paid website that set no number. */
  standard: string;
  /** {words} */
  standardHint: string;
  /** Free: {min} and {max}. */
  freeRange: string;
  freeHint: string;
  writeLonger: string;
  /** In place of the writing step, while the article waits. */
  waitingTitle: string;
  waitingBody: string;
  /** A button's answer (chat, pictures, ideas, free tools) while the service is paused. */
  busy: string;
};

export const DEC18_SPENDING: Record<Locale, Dec18SpendingCopy> = {
  en: {
    standard: "Standard",
    standardHint: "About {words} words. Choose Custom to set your own length.",
    freeRange: "{min} to {max} words",
    freeHint: "Articles on the Free plan have this length.",
    writeLonger: "Write longer articles",
    waitingTitle: "Your article is waiting",
    waitingBody: "Writing starts again by itself. You do not need to do anything, and the article still counts only once.",
    busy: "This is not available right now. Please try again later.",
  },
  es: {
    standard: "Estándar",
    standardHint: "Unas {words} palabras. Elija Personalizado para fijar su propia extensión.",
    freeRange: "De {min} a {max} palabras",
    freeHint: "Los artículos del plan Free tienen esta extensión.",
    writeLonger: "Escribir artículos más largos",
    waitingTitle: "Su artículo está en espera",
    waitingBody: "La redacción se reanuda sola. No tiene que hacer nada y el artículo solo cuenta una vez.",
    busy: "Esto no está disponible en este momento. Inténtelo de nuevo más tarde.",
  },
  fr: {
    standard: "Standard",
    standardHint: "Environ {words} mots. Choisissez Personnalisé pour fixer votre propre longueur.",
    freeRange: "De {min} à {max} mots",
    freeHint: "Les articles du plan Free ont cette longueur.",
    writeLonger: "Écrire des articles plus longs",
    waitingTitle: "Votre article est en attente",
    waitingBody: "La rédaction reprendra d'elle-même. Vous n'avez rien à faire et l'article n'est compté qu'une fois.",
    busy: "Cette fonction n'est pas disponible pour le moment. Veuillez réessayer plus tard.",
  },
  it: {
    standard: "Standard",
    standardHint: "Circa {words} parole. Scelga Personalizzata per impostare la lunghezza che preferisce.",
    freeRange: "Da {min} a {max} parole",
    freeHint: "Gli articoli del piano Free hanno questa lunghezza.",
    writeLonger: "Scrivere articoli più lunghi",
    waitingTitle: "Il Suo articolo è in attesa",
    waitingBody: "La scrittura riprenderà da sola. Non deve fare nulla e l'articolo viene conteggiato una sola volta.",
    busy: "Al momento non è disponibile. Riprovi più tardi.",
  },
  de: {
    standard: "Standard",
    standardHint: "Etwa {words} Wörter. Wählen Sie „Eigene“, um die Länge selbst festzulegen.",
    freeRange: "{min} bis {max} Wörter",
    freeHint: "Artikel im Free-Tarif haben diese Länge.",
    writeLonger: "Längere Artikel schreiben",
    waitingTitle: "Ihr Artikel wartet",
    waitingBody: "Das Schreiben geht von selbst weiter. Sie müssen nichts tun, und der Artikel zählt nur einmal.",
    busy: "Das ist im Moment nicht verfügbar. Bitte versuchen Sie es später noch einmal.",
  },
  ro: {
    standard: "Standard",
    standardHint: "Aproximativ {words} de cuvinte. Alegeți Personalizat pentru a stabili propria lungime.",
    freeRange: "Între {min} și {max} de cuvinte",
    freeHint: "Articolele din planul Free au această lungime.",
    writeLonger: "Scrieți articole mai lungi",
    waitingTitle: "Articolul dumneavoastră așteaptă",
    waitingBody: "Scrierea continuă de la sine. Nu trebuie să faceți nimic, iar articolul se numără o singură dată.",
    busy: "Momentan nu este disponibil. Vă rugăm să încercați din nou mai târziu.",
  },
};
