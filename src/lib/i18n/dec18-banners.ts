import type { Locale } from "@/lib/i18n/config";

/**
 * Article settings: the website's own look, read from its pages for the
 * article banners (lib/brand/site-look.ts).
 */
export type SiteColoursCopy = {
  /** The button, and while it reads. */
  read: string;
  reading: string;
  /** Under the button: what the colours are for. */
  hint: string;
  /** "Found on your website:" before the colours. */
  found: string;
  main: string;
  second: string;
  /** Beside them when the customer has typed a brand colour, which is used instead. */
  yoursWins: string;
  /** Read, but no colour of its own was found. */
  nothing: string;
  /** The website did not answer. */
  failed: string;
  /** Pressed again within a minute. */
  wait: string;
};

export const SITE_COLOURS_COPY: Record<Locale, SiteColoursCopy> = {
  en: {
    read: "Read colours from my website",
    reading: "Reading your website...",
    hint: "The article banners use your website's own colours, logo and phone number. RepGet reads them when it writes your next article, or now with this button.",
    found: "Found on your website:",
    main: "Main colour",
    second: "Second colour",
    yoursWins: "The banners use the brand colour you chose above.",
    nothing: "No clear brand colour was found on your website. You can choose one above.",
    failed: "Your website could not be read just now. Please try again later, or choose a colour above.",
    wait: "Your website was read a moment ago. Please try again in a minute.",
  },
  es: {
    read: "Leer los colores de mi web",
    reading: "Leyendo su web...",
    hint: "Los banners de los artículos usan los colores, el logotipo y el teléfono de su web. RepGet los lee cuando escribe su próximo artículo, o ahora con este botón.",
    found: "Encontrado en su web:",
    main: "Color principal",
    second: "Segundo color",
    yoursWins: "Los banners usan el color de marca que ha elegido arriba.",
    nothing: "No se ha encontrado un color de marca claro en su web. Puede elegir uno arriba.",
    failed: "No se ha podido leer su web en este momento. Inténtelo más tarde o elija un color arriba.",
    wait: "Su web se acaba de leer. Inténtelo de nuevo en un minuto.",
  },
  fr: {
    read: "Lire les couleurs de mon site",
    reading: "Lecture de votre site...",
    hint: "Les bannières des articles utilisent les couleurs, le logo et le numéro de téléphone de votre site. RepGet les lit lorsqu’il rédige votre prochain article, ou maintenant avec ce bouton.",
    found: "Trouvé sur votre site :",
    main: "Couleur principale",
    second: "Deuxième couleur",
    yoursWins: "Les bannières utilisent la couleur de marque que vous avez choisie ci-dessus.",
    nothing: "Aucune couleur de marque claire n’a été trouvée sur votre site. Vous pouvez en choisir une ci-dessus.",
    failed: "Votre site n’a pas pu être lu pour le moment. Réessayez plus tard ou choisissez une couleur ci-dessus.",
    wait: "Votre site vient d’être lu. Réessayez dans une minute.",
  },
  it: {
    read: "Leggi i colori dal mio sito",
    reading: "Lettura del sito in corso...",
    hint: "I banner degli articoli usano i colori, il logo e il numero di telefono del suo sito. RepGet li legge quando scrive il prossimo articolo, oppure ora con questo pulsante.",
    found: "Trovato sul suo sito:",
    main: "Colore principale",
    second: "Secondo colore",
    yoursWins: "I banner usano il colore del marchio che ha scelto qui sopra.",
    nothing: "Sul suo sito non è stato trovato un colore del marchio chiaro. Può sceglierne uno qui sopra.",
    failed: "Al momento non è stato possibile leggere il suo sito. Riprovi più tardi o scelga un colore qui sopra.",
    wait: "Il suo sito è stato letto un attimo fa. Riprovi tra un minuto.",
  },
  de: {
    read: "Farben von meiner Website lesen",
    reading: "Ihre Website wird gelesen...",
    hint: "Die Artikelbanner verwenden die Farben, das Logo und die Telefonnummer Ihrer Website. RepGet liest sie, wenn der nächste Artikel geschrieben wird, oder jetzt mit dieser Schaltfläche.",
    found: "Auf Ihrer Website gefunden:",
    main: "Hauptfarbe",
    second: "Zweite Farbe",
    yoursWins: "Die Banner verwenden die Markenfarbe, die Sie oben gewählt haben.",
    nothing: "Auf Ihrer Website wurde keine eindeutige Markenfarbe gefunden. Sie können oben eine wählen.",
    failed: "Ihre Website konnte gerade nicht gelesen werden. Versuchen Sie es später noch einmal oder wählen Sie oben eine Farbe.",
    wait: "Ihre Website wurde gerade erst gelesen. Versuchen Sie es in einer Minute noch einmal.",
  },
  ro: {
    read: "Citește culorile de pe site-ul meu",
    reading: "Se citește site-ul...",
    hint: "Bannerele articolelor folosesc culorile, sigla și numărul de telefon de pe site-ul dumneavoastră. RepGet le citește când scrie următorul articol sau acum, cu acest buton.",
    found: "Găsit pe site-ul dumneavoastră:",
    main: "Culoarea principală",
    second: "A doua culoare",
    yoursWins: "Bannerele folosesc culoarea de brand aleasă de dumneavoastră mai sus.",
    nothing: "Nu am găsit o culoare de brand clară pe site-ul dumneavoastră. Puteți alege una mai sus.",
    failed: "Site-ul dumneavoastră nu a putut fi citit acum. Încercați mai târziu sau alegeți o culoare mai sus.",
    wait: "Site-ul a fost citit chiar acum. Încercați din nou peste un minut.",
  },
};
