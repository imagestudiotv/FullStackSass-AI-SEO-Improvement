import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * The few words a guarded article's banners and cards print themselves
 * (own-words.ts): built around the business's own offer, in the nine
 * languages articles are written in, with no "we" or "I", so they fit an
 * article in any voice. They promise nothing: what the offer is, its price as
 * the page writes it, and where the details are.
 */

type OwnBlockWords = {
  /** "Platter for 6 people at Brightframe Studio" */
  offerAt: (offer: string, name: string) => string;
  /** After the price in the footer. */
  details: (name: string) => string;
  /** The button to the offer's own page. */
  seeDetails: string;
  mapLine: string;
  contactLine: string;
  /** Only for the languages look.ts has no words for: the neutral banner and the cards' headings. */
  neutral?: {
    button: (name: string) => string;
    headerLine: (name: string) => string;
    footerHeadline: string;
    footerLine: (name: string) => string;
    mapHeading: (name: string) => string;
    contactHeading: (name: string) => string;
  };
};

const WORDS: Record<string, OwnBlockWords> = {
  English: {
    offerAt: (offer, name) => `${offer} at ${name}`,
    details: (name) => `See the details on the ${name} website.`,
    seeDetails: "See the details",
    mapLine: "The address is below.",
    contactLine: "Questions about this topic? The contact details are here.",
  },
  Spanish: {
    offerAt: (offer, name) => `${offer} en ${name}`,
    details: (name) => `Consulta los detalles en la web de ${name}.`,
    seeDetails: "Ver los detalles",
    mapLine: "La dirección está aquí abajo.",
    contactLine: "¿Preguntas sobre este tema? Aquí están los datos de contacto.",
  },
  French: {
    offerAt: (offer, name) => `${offer} chez ${name}`,
    details: (name) => `Les détails sont sur le site de ${name}.`,
    seeDetails: "Voir les détails",
    mapLine: "L’adresse se trouve ci-dessous.",
    contactLine: "Des questions sur ce sujet ? Voici les coordonnées.",
  },
  Italian: {
    offerAt: (offer, name) => `${offer} da ${name}`,
    details: (name) => `I dettagli sono sul sito di ${name}.`,
    seeDetails: "Vedi i dettagli",
    mapLine: "L’indirizzo è qui sotto.",
    contactLine: "Domande su questo argomento? Ecco i contatti.",
  },
  German: {
    offerAt: (offer, name) => `${offer} bei ${name}`,
    details: (name) => `Die Details stehen auf der Website von ${name}.`,
    seeDetails: "Details ansehen",
    mapLine: "Die Adresse steht unten.",
    contactLine: "Fragen zu diesem Thema? Hier sind die Kontaktdaten.",
  },
  Portuguese: {
    offerAt: (offer, name) => `${offer}, por ${name}`,
    details: (name) => `Os detalhes estão no site de ${name}.`,
    seeDetails: "Ver os detalhes",
    mapLine: "O endereço está abaixo.",
    contactLine: "Dúvidas sobre este tema? As informações de contato estão aqui.",
    neutral: {
      button: (name) => `Visitar ${name}`,
      headerLine: (name) => `Conheça o que ${name} oferece.`,
      footerHeadline: "Pronto para o próximo passo?",
      footerLine: (name) => `Saiba mais sobre ${name} e o que oferece.`,
      mapHeading: (name) => `Visitar ${name}`,
      contactHeading: (name) => `Contato: ${name}`,
    },
  },
  Dutch: {
    offerAt: (offer, name) => `${offer} bij ${name}`,
    details: (name) => `De details staan op de website van ${name}.`,
    seeDetails: "Bekijk de details",
    mapLine: "Het adres staat hieronder.",
    contactLine: "Vragen over dit onderwerp? Hier staan de contactgegevens.",
    neutral: {
      button: (name) => `Bezoek ${name}`,
      headerLine: (name) => `Bekijk wat ${name} aanbiedt.`,
      footerHeadline: "Klaar voor de volgende stap?",
      footerLine: (name) => `Lees meer over ${name} en het aanbod.`,
      mapHeading: (name) => `Bezoek ${name}`,
      contactHeading: (name) => `Contact met ${name}`,
    },
  },
  Polish: {
    offerAt: (offer, name) => `${offer} w ofercie ${name}`,
    details: (name) => `Szczegóły są na stronie ${name}.`,
    seeDetails: "Zobacz szczegóły",
    mapLine: "Adres znajduje się poniżej.",
    contactLine: "Pytania na ten temat? Oto dane kontaktowe.",
    neutral: {
      button: (name) => `Odwiedź ${name}`,
      headerLine: (name) => `Zobacz, co oferuje ${name}.`,
      footerHeadline: "Czas na następny krok?",
      footerLine: (name) => `Więcej o ${name} i ofercie na stronie firmy.`,
      mapHeading: (name) => `Odwiedź ${name}`,
      contactHeading: (name) => `Kontakt: ${name}`,
    },
  },
  Romanian: {
    offerAt: (offer, name) => `${offer} la ${name}`,
    details: (name) => `Detaliile sunt pe site-ul ${name}.`,
    seeDetails: "Vedeți detaliile",
    mapLine: "Adresa este mai jos.",
    contactLine: "Întrebări despre acest subiect? Datele de contact sunt aici.",
  },
};

/** The words in the article's language ("Romanian", "ro", "ro-RO"); English for any other, as look.ts does. */
export function ownBlockWords(language: string | null | undefined): OwnBlockWords {
  const name = normalizeLanguage(language ?? null) ?? normalizeLanguage((language ?? "").split(/[-_]/)[0] ?? null);
  return WORDS[name ?? "English"] ?? WORDS.English!;
}
