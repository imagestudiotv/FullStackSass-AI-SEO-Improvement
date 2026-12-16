import type { Locale } from "@/lib/i18n/config";
import type { Step2Kind } from "@/lib/opportunities/deep/step2/kinds";

import type { StepCopy } from "./types";

/**
 * Step 2 of the deeper checks, six languages, formal address. {languages} and
 * {language} are the languages' own names ("Español"), the same for every
 * reader. {usual} is always a round number of 300 or more.
 */
export const STEP2_COPY: Record<Locale, StepCopy<Step2Kind>> = {
  en: {
    kinds: {
      thin_pages: "More convincing service pages",
      unfinished_translation: "Complete translations",
      slow_pages: "Faster pages on phones",
      service_page_gaps: "Service pages that answer and invite",
      unclear_first_screen: "A clear first screen",
    },
    titles: {
      thin_pages: "Important pages with very little text",
      unfinished_translation: "Where visitors leave their language",
      slow_pages: "How long these pages take to show on a phone",
      service_page_gaps: "What is missing on these service pages",
      unclear_first_screen: "The first words on your homepage",
    },
    notes: {
      thin_words: "Only {count} word of text. Your comparable pages have about {usual}.|Only {count} words of text. Your comparable pages have about {usual}.",
      translation_missing: "Not available in: {languages}",
      translation_link: "This link opens a page in another language, although the same page exists in {language}: {page}",
      page_seconds: "{seconds} seconds until the main content shows",
      gap_contact: "No button, form or number to get in touch on the page",
      gap_contact_reviews: "No way to get in touch on the page and no customer reviews",
      gap_contact_questions: "No way to get in touch on the page and no answers to common questions",
      gap_contact_reviews_questions: "No way to get in touch on the page, no customer reviews and no answers to common questions",
      gap_reviews_questions: "No customer reviews and no answers to common questions",
      first_screen: "Does not say what your business offers",
    },
  },
  es: {
    kinds: {
      thin_pages: "Páginas de servicios más convincentes",
      unfinished_translation: "Traducciones completas",
      slow_pages: "Páginas más rápidas en el móvil",
      service_page_gaps: "Páginas de servicios que responden e invitan",
      unclear_first_screen: "Una primera pantalla clara",
    },
    titles: {
      thin_pages: "Páginas importantes con muy poco texto",
      unfinished_translation: "Dónde sus visitantes pierden su idioma",
      slow_pages: "Cuánto tardan estas páginas en verse en un móvil",
      service_page_gaps: "Qué falta en estas páginas de servicios",
      unclear_first_screen: "Las primeras palabras de su página de inicio",
    },
    notes: {
      thin_words: "Solo {count} palabra de texto. Sus páginas comparables tienen unas {usual}.|Solo {count} palabras de texto. Sus páginas comparables tienen unas {usual}.",
      translation_missing: "No disponible en: {languages}",
      translation_link: "Este enlace abre una página en otro idioma, aunque la misma página existe en {language}: {page}",
      page_seconds: "{seconds} segundos hasta que se ve el contenido principal",
      gap_contact: "Ningún botón, formulario ni número para contactar en la página",
      gap_contact_reviews: "Ninguna forma de contactar en la página ni opiniones de clientes",
      gap_contact_questions: "Ninguna forma de contactar en la página ni respuestas a preguntas habituales",
      gap_contact_reviews_questions: "Ninguna forma de contactar en la página, ni opiniones de clientes ni respuestas a preguntas habituales",
      gap_reviews_questions: "Sin opiniones de clientes ni respuestas a preguntas habituales",
      first_screen: "No dice qué ofrece su negocio",
    },
  },
  fr: {
    kinds: {
      thin_pages: "Des pages de services plus convaincantes",
      unfinished_translation: "Des traductions complètes",
      slow_pages: "Des pages plus rapides sur téléphone",
      service_page_gaps: "Des pages de services qui répondent et invitent",
      unclear_first_screen: "Un premier écran clair",
    },
    titles: {
      thin_pages: "Pages importantes avec très peu de texte",
      unfinished_translation: "Où vos visiteurs perdent leur langue",
      slow_pages: "Le temps d'affichage de ces pages sur un téléphone",
      service_page_gaps: "Ce qui manque sur ces pages de services",
      unclear_first_screen: "Les premiers mots de votre page d'accueil",
    },
    notes: {
      thin_words: "Seulement {count} mot de texte. Vos pages comparables en ont environ {usual}.|Seulement {count} mots de texte. Vos pages comparables en ont environ {usual}.",
      translation_missing: "Non disponible en : {languages}",
      translation_link: "Ce lien ouvre une page dans une autre langue, alors que la même page existe en {language} : {page}",
      page_seconds: "{seconds} secondes avant que le contenu principal s'affiche",
      gap_contact: "Aucun bouton, formulaire ou numéro pour vous contacter sur la page",
      gap_contact_reviews: "Aucun moyen de vous contacter sur la page et aucun avis de clients",
      gap_contact_questions: "Aucun moyen de vous contacter sur la page et aucune réponse aux questions courantes",
      gap_contact_reviews_questions: "Aucun moyen de vous contacter sur la page, aucun avis de clients et aucune réponse aux questions courantes",
      gap_reviews_questions: "Aucun avis de clients et aucune réponse aux questions courantes",
      first_screen: "Ne dit pas ce que propose votre entreprise",
    },
  },
  it: {
    kinds: {
      thin_pages: "Pagine dei servizi più convincenti",
      unfinished_translation: "Traduzioni complete",
      slow_pages: "Pagine più veloci sul telefono",
      service_page_gaps: "Pagine dei servizi che rispondono e invitano",
      unclear_first_screen: "Una prima schermata chiara",
    },
    titles: {
      thin_pages: "Pagine importanti con pochissimo testo",
      unfinished_translation: "Dove i visitatori perdono la loro lingua",
      slow_pages: "Quanto impiegano queste pagine ad apparire sul telefono",
      service_page_gaps: "Che cosa manca in queste pagine dei servizi",
      unclear_first_screen: "Le prime parole della Sua homepage",
    },
    notes: {
      thin_words: "Solo {count} parola di testo. Le Sue pagine paragonabili ne hanno circa {usual}.|Solo {count} parole di testo. Le Sue pagine paragonabili ne hanno circa {usual}.",
      translation_missing: "Non disponibile in: {languages}",
      translation_link: "Questo link apre una pagina in un'altra lingua, anche se la stessa pagina esiste in {language}: {page}",
      page_seconds: "{seconds} secondi prima che appaia il contenuto principale",
      gap_contact: "Nessun pulsante, modulo o numero per contattarLa nella pagina",
      gap_contact_reviews: "Nessun modo per contattarLa nella pagina e nessuna recensione di clienti",
      gap_contact_questions: "Nessun modo per contattarLa nella pagina e nessuna risposta alle domande frequenti",
      gap_contact_reviews_questions: "Nessun modo per contattarLa nella pagina, nessuna recensione di clienti e nessuna risposta alle domande frequenti",
      gap_reviews_questions: "Nessuna recensione di clienti e nessuna risposta alle domande frequenti",
      first_screen: "Non dice che cosa offre la Sua attività",
    },
  },
  de: {
    kinds: {
      thin_pages: "Überzeugendere Leistungsseiten",
      unfinished_translation: "Vollständige Übersetzungen",
      slow_pages: "Schnellere Seiten auf dem Handy",
      service_page_gaps: "Leistungsseiten, die antworten und einladen",
      unclear_first_screen: "Ein klarer erster Bildschirm",
    },
    titles: {
      thin_pages: "Wichtige Seiten mit sehr wenig Text",
      unfinished_translation: "Wo Ihre Besucher ihre Sprache verlieren",
      slow_pages: "So lange brauchen diese Seiten auf dem Handy",
      service_page_gaps: "Was auf diesen Leistungsseiten fehlt",
      unclear_first_screen: "Die ersten Worte auf Ihrer Startseite",
    },
    notes: {
      thin_words: "Nur {count} Wort Text. Ihre vergleichbaren Seiten haben etwa {usual}.|Nur {count} Wörter Text. Ihre vergleichbaren Seiten haben etwa {usual}.",
      translation_missing: "Nicht verfügbar in: {languages}",
      translation_link: "Dieser Link öffnet eine Seite in einer anderen Sprache, obwohl es dieselbe Seite in dieser Sprache gibt ({language}): {page}",
      page_seconds: "{seconds} Sekunden, bis der Hauptinhalt erscheint",
      gap_contact: "Keine Schaltfläche, kein Formular und keine Nummer zur Kontaktaufnahme auf der Seite",
      gap_contact_reviews: "Keine Kontaktmöglichkeit auf der Seite und keine Kundenbewertungen",
      gap_contact_questions: "Keine Kontaktmöglichkeit auf der Seite und keine Antworten auf häufige Fragen",
      gap_contact_reviews_questions: "Keine Kontaktmöglichkeit auf der Seite, keine Kundenbewertungen und keine Antworten auf häufige Fragen",
      gap_reviews_questions: "Keine Kundenbewertungen und keine Antworten auf häufige Fragen",
      first_screen: "Sagt nicht, was Ihr Unternehmen anbietet",
    },
  },
  ro: {
    kinds: {
      thin_pages: "Pagini de servicii mai convingătoare",
      unfinished_translation: "Traduceri complete",
      slow_pages: "Pagini mai rapide pe telefon",
      service_page_gaps: "Pagini de servicii care răspund și invită",
      unclear_first_screen: "Un prim ecran clar",
    },
    titles: {
      thin_pages: "Pagini importante cu foarte puțin text",
      unfinished_translation: "Unde vizitatorii își pierd limba",
      slow_pages: "Cât durează până apar aceste pagini pe telefon",
      service_page_gaps: "Ce lipsește pe aceste pagini de servicii",
      unclear_first_screen: "Primele cuvinte de pe pagina dumneavoastră principală",
    },
    notes: {
      thin_words:
        "Doar {count} cuvânt de text. Paginile dumneavoastră comparabile au aproximativ {usual}.|Doar {count} cuvinte de text. Paginile dumneavoastră comparabile au aproximativ {usual}.|Doar {count} de cuvinte de text. Paginile dumneavoastră comparabile au aproximativ {usual}.",
      translation_missing: "Nu este disponibilă în: {languages}",
      translation_link: "Acest link deschide o pagină în altă limbă, deși aceeași pagină există în {language}: {page}",
      page_seconds: "{seconds} secunde până apare conținutul principal",
      gap_contact: "Niciun buton, formular sau număr de contact pe pagină",
      gap_contact_reviews: "Nicio modalitate de contact pe pagină și nicio recenzie de la clienți",
      gap_contact_questions: "Nicio modalitate de contact pe pagină și niciun răspuns la întrebările frecvente",
      gap_contact_reviews_questions: "Nicio modalitate de contact pe pagină, nicio recenzie de la clienți și niciun răspuns la întrebările frecvente",
      gap_reviews_questions: "Nicio recenzie de la clienți și niciun răspuns la întrebările frecvente",
      first_screen: "Nu spune ce oferă afacerea dumneavoastră",
    },
  },
};
